import { CATALOG, CATEGORIES, PROTEINS } from './catalog.js';
import { SEED } from './seed.js';
import { getState, update, subscribe } from './store.js';
import { generateRecipes, fetchImage } from './ai.js';

const DAYS = ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota', 'Neděle'];
const DAYS_SHORT = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
const CUISINES = ['Asijská (libovolná)', 'Japonská', 'Čínská', 'Thajská', 'Korejská', 'Vietnamská', 'Indická', 'Italská', 'Řecká', 'Turecká', 'Mexická', 'Středomořská', 'Americká', 'Česká (lehká)'];

// ---------- data ----------
const seedRecipes = SEED.map((r) => ({
  ...r, source: 'seed', servings: 2,
  ingredients: r.ing.map(([id, amount]) => {
    const c = CATALOG[id];
    if (!c) console.warn('Neznámá surovina', id);
    return { catalogId: id, name: c.name, amount, unit: c.unit, label: c.label, category: c.cat };
  }),
}));

let deals = [];
let dealsUpdated = null;
const todayISO = () => new Date().toISOString().slice(0, 10);
fetch('data/deals.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
  deals = (d.items || []).filter((x) => !x.validTo || x.validTo >= todayISO());
  dealsUpdated = d.updated;
  render();
}).catch(() => {});

const S = () => getState();
const allRecipes = () => [...S().aiRecipes, ...seedRecipes];
const getRecipe = (id) => allRecipes().find((r) => r.id === id);

const view = { tab: 'recipes', q: '', cuisine: '', protein: '', favOnly: false, aiOnly: false, modal: null, pickDay: null, gen: { open: false, busy: false, err: '', ing: '', cuisine: '', count: 4 } };

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const kc = (n) => `${Math.round(n).toLocaleString('cs-CZ')} Kč`;
const num = (n) => (Math.round(n * 10) / 10).toLocaleString('cs-CZ');
function fmtAmount(amount, unit, label) {
  if (unit === 'g') return amount >= 1000 ? `${num(amount / 1000)} kg` : `${Math.round(amount)} g`;
  if (unit === 'ml') return amount >= 1000 ? `${num(amount / 1000)} l` : `${Math.round(amount)} ml`;
  return label && label !== 'ks' ? `${num(amount)}× ${label}` : `${num(amount)} ks`;
}

// v:2 = fotky z přísnějšího filtru; starší záznamy (i „nic nenalezeno“) bereme jako nenačtené
const imgOf = (r) => { const v = S().images[r.id]; return v && v.v === 2 && v.url ? v : null; };
function imgStyle(r) {
  const img = imgOf(r);
  if (img?.url) return `background-image:url('${esc(img.url)}')`;
  loadImage(r);
  return '';
}
function loadImage(r) {
  if (S().images[r.id]?.v === 2) return; // už hledáno novým filtrem (i když nic nenašel)
  const preload = (url) => new Promise((ok) => { if (!url) return ok(false); const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); i.src = url; });
  fetchImage(r.img || r.name, S().settings.pexelsKey, (S().imgSkip || {})[r.id] || 0).then(async (img) => {
    // fotku ukážeme až po stažení, ať nejsou prázdné karty
    if (img && !(await preload(img.url))) img = (await preload(img.alt)) ? { ...img, url: img.alt } : null;
    update((s) => { s.images[r.id] = img || { v: 2, url: null }; }, { silent: true });
    if (!img) return;
    document.querySelectorAll(`[data-img="${r.id}"]`).forEach((el) => { el.style.backgroundImage = `url('${img.url}')`; el.classList.add('has-img'); });
  });
}
const thumb = (r, cls = '') => `<div class="thumb ${cls} ${imgOf(r)?.url ? 'has-img' : ''}" data-img="${r.id}" style="${imgStyle(r)}"><span class="emoji">${r.emoji}</span></div>`;

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- filtrování ----------
const mainCuisine = (c) => String(c || '').split(/[\/,(]/)[0].trim();
function filtered() {
  const st = S();
  const terms = view.q.split(',').map((t) => norm(t.trim())).filter(Boolean);
  return allRecipes().filter((r) => {
    if (st.hidden.includes(r.id)) return false;
    if (view.favOnly && !st.favs.includes(r.id)) return false;
    if (view.aiOnly && r.source !== 'ai') return false;
    if (view.protein && r.protein !== view.protein) return false;
    if (view.cuisine && mainCuisine(r.cuisine) !== view.cuisine) return false;
    if (terms.length) {
      const hay = norm(r.name + ' ' + r.cuisine + ' ' + r.ingredients.map((i) => i.name).join(' '));
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

// ---------- plán ----------
function pickRandom(exclude, prevProtein, usedCuisines) {
  const st = S();
  const pool = allRecipes().filter((r) => !st.hidden.includes(r.id) && !exclude.includes(r.id));
  if (!pool.length) return null;
  const scored = pool.map((r) => ({ r, s: Math.random() + (r.protein !== prevProtein ? 1 : 0) + (usedCuisines.includes(r.cuisine) ? 0 : 0.6) + (st.favs.includes(r.id) ? 0.4 : 0) }));
  scored.sort((a, b) => b.s - a.s);
  return scored[0].r.id;
}
function fillWeek(onlyEmpty = true) {
  update((s) => {
    for (let i = 0; i < 7; i++) {
      if (onlyEmpty && s.plan[i]) continue;
      const prev = s.plan[i - 1] ? getRecipe(s.plan[i - 1]) : null;
      const used = s.plan.filter(Boolean).map((id) => getRecipe(id)?.cuisine);
      s.plan[i] = pickRandom(s.plan.filter(Boolean), prev?.protein, used);
    }
    s.checked = {};
  });
}

// ---------- nákupní seznam ----------
// všechny akce pro surovinu v našich obchodech, nejlevnější první (u každého obchodu jen jeho nejlevnější)
// Skutečná útrata: kolik celých balení musíš koupit (10kg pytel brambor není výhra, když potřebuješ 1 kg).
function dealCost(d, unit, buy) {
  if (d.packQty) { const packs = Math.max(1, Math.ceil(buy / d.packQty - 0.05)); return { cost: packs * d.packPrice, packs }; }
  return { cost: costOf(unit, buy, d.price), packs: null };
}
function offersFor(item, unit, buy) {
  if (!item.catalogId) return [];
  const shops = S().settings.shops;
  const best = {};
  deals.forEach((d) => {
    if (d.catalogId !== item.catalogId || !shops.includes(d.shop)) return;
    const o = { ...d, ...dealCost(d, unit, buy) };
    if (!best[d.shop] || o.cost < best[d.shop].cost) best[d.shop] = o;
  });
  return Object.values(best).sort((a, b) => a.cost - b.cost);
}
const pol = (n) => `${n} ${n === 1 ? 'položka' : n < 5 ? 'položky' : 'položek'}`;
const unitLabel = (unit) => (unit === 'g' ? 'kg' : unit === 'ml' ? 'l' : 'ks');
const costOf = (unit, buy, unitPrice) => (unitPrice == null ? null : unit === 'ks' ? buy * unitPrice : (buy / 1000) * unitPrice);
function fmtValid(d) {
  const f = (iso) => { const [, m, day] = iso.split('-'); return `${+day}. ${+m}.`; };
  if (d.validFrom && d.validFrom > todayISO()) return `od ${f(d.validFrom)}${d.validTo ? ` do ${f(d.validTo)}` : ''}`;
  return d.validTo ? `do ${f(d.validTo)}` : '';
}
function shoppingList() {
  const st = S();
  const map = new Map();
  st.plan.forEach((id, day) => {
    const r = id && getRecipe(id);
    if (!r) return;
    const factor = st.settings.portions / (r.servings || 2);
    r.ingredients.forEach((ing) => {
      const key = ing.catalogId || `${norm(ing.name)}|${ing.unit}`;
      const it = map.get(key) || { key, name: ing.name, unit: ing.unit, label: ing.label, category: ing.category, catalogId: ing.catalogId, amount: 0, days: new Set() };
      it.amount += ing.amount * factor;
      it.days.add(DAYS_SHORT[day]);
      map.set(key, it);
    });
  });
  const items = [...map.values()].map((it) => {
    const buy = it.unit === 'ks' && it.category !== 'spiz' ? Math.ceil(it.amount - 0.05) : it.amount;
    const regular = CATALOG[it.catalogId]?.price ?? null;
    const regularCost = costOf(it.unit, buy, regular);
    // akce, která i po zaokrouhlení na celá balení vyjde dráž než běžná cena, nemá smysl
    const offers = offersFor(it, it.unit, buy).filter((o) => regularCost == null || o.cost <= regularCost * 1.15 || it.category === 'spiz');
    return { ...it, buy, offers, regular, regularCost };
  });
  // Položky bez akce přiřadíme do obchodu, kde kupujeme nejvíc akčních věcí (ať je co nejméně zastávek).
  const counts = {};
  items.forEach((i) => { if (i.offers[0] && i.category !== 'spiz') counts[i.offers[0].shop] = (counts[i.offers[0].shop] || 0) + 1; });
  const mainShop = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || st.settings.shops[0] || 'Kdekoli';
  return items.map((it) => {
    const override = st.shopOverride[it.key];
    const deal = override ? it.offers.find((o) => o.shop === override) || null : it.offers[0] || null;
    const shop = override || deal?.shop || mainShop;
    const price = deal ? deal.cost : it.regularCost;
    const saving = deal && it.regularCost ? Math.max(0, it.regularCost - price) : 0;
    return { ...it, deal, shop, price, saving };
  });
}
function listAsText(items) {
  const byShop = groupBy(items.filter((i) => !S().checked[i.key]), (i) => (i.category === 'spiz' ? 'SPÍŽ (zkontroluj doma)' : i.shop));
  return Object.entries(byShop).map(([shop, its]) => `${shop.toUpperCase()}\n` + its.map((i) =>
    `☐ ${i.name} – ${fmtAmount(i.buy, i.unit, i.label)}${i.deal ? ` · AKCE ${num(i.deal.price)} Kč/${unitLabel(i.unit)} (${i.deal.title}${i.deal.note ? ', ' + i.deal.note : ''}) ${fmtValid(i.deal)}` : ''}`).join('\n')).join('\n\n');
}
function groupBy(arr, fn) { return arr.reduce((o, x) => ((o[fn(x)] ||= []).push(x), o), {}); }

// ---------- views ----------
function recipeCard(r) {
  const fav = S().favs.includes(r.id);
  return `<article class="card" data-action="open" data-id="${r.id}">
    ${thumb(r)}
    <button class="fav ${fav ? 'on' : ''}" data-action="fav" data-id="${r.id}" title="Oblíbené">${fav ? '♥' : '♡'}</button>
    ${r.source === 'ai' ? '<span class="ai-badge">✨ AI</span>' : ''}
    <div class="card-body">
      <div class="meta">${esc(r.cuisine)} · ${r.time} min</div>
      <h3>${esc(r.name)}</h3>
      <div class="macros"><b>${r.kcal}</b> kcal · <b>${r.p} g</b> bílkovin</div>
    </div>
  </article>`;
}

function viewRecipes() {
  const list = filtered();
  const cuisines = [...new Set(allRecipes().map((r) => mainCuisine(r.cuisine)))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'cs'));
  const g = view.gen;
  return `
  ${view.pickDay != null ? `<div class="banner">Vybíráš oběd na <b>${DAYS[view.pickDay]}</b>. Klikni na recept. <button class="link" data-action="cancel-pick">Zrušit</button></div>` : ''}
  <section class="gen ${g.open ? 'open' : ''}">
    <button class="gen-toggle" data-action="gen-toggle"><span>✨ Vymysli nové recepty</span><span class="muted">${S().settings.geminiKey ? 'Gemini AI' : 'nejdřív nastav Gemini klíč'}</span></button>
    ${g.open ? `<div class="gen-form">
      <label>Mám doma / chci použít<input id="gen-ing" placeholder="např. kuřecí prsa, brokolice" value="${esc(g.ing)}"></label>
      <label>Kuchyně<select id="gen-cuisine"><option value="">Překvap mě</option>${CUISINES.map((c) => `<option ${g.cuisine === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>Kolik receptů<select id="gen-count">${[2, 4, 6].map((n) => `<option value="${n}" ${g.count == n ? 'selected' : ''}>${n} ${n < 5 ? 'recepty' : 'receptů'}</option>`).join('')}</select></label>
      <button class="btn primary" data-action="generate" ${g.busy ? 'disabled' : ''}>${g.busy ? '<span class="spin"></span> Vařím nápady…' : 'Vymyslet'}</button>
      ${g.err ? `<p class="err">${esc(g.err)}</p>` : ''}
    </div>` : ''}
  </section>
  <div class="filters">
    <input id="search" type="search" placeholder="Hledat jídlo nebo suroviny…" value="${esc(view.q)}">
    <div class="filter-row">
      <button class="chip ${view.favOnly ? 'on' : ''}" data-action="toggle" data-k="favOnly" title="Jen oblíbené">♥</button>
      <button class="chip ${view.aiOnly ? 'on' : ''}" data-action="toggle" data-k="aiOnly" title="Jen vymyšlené AI">✨ AI</button>
      <select id="f-protein" class="fsel ${view.protein ? 'on' : ''}"><option value="">Maso: vše</option>${PROTEINS.filter((p) => allRecipes().some((r) => r.protein === p)).map((p) => `<option ${view.protein === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <select id="f-cuisine" class="fsel ${view.cuisine ? 'on' : ''}"><option value="">Kuchyně: vše</option>${cuisines.map((c) => `<option ${view.cuisine === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    </div>
  </div>
  <div class="grid" id="grid">${list.map(recipeCard).join('') || '<p class="empty">Nic nenalezeno. Zkus jiný filtr, nebo si nech vymyslet nové recepty ✨</p>'}</div>`;
}

function viewWeek() {
  const st = S();
  const planned = st.plan.map((id) => id && getRecipe(id)).filter(Boolean);
  const avg = (k) => (planned.length ? Math.round(planned.reduce((a, r) => a + r[k], 0) / planned.length) : 0);
  return `
  <div class="toolbar">
    <h2>Obědy na týden</h2>
    <div class="row">
      <button class="btn primary" data-action="fill">🎲 Doplnit prázdné dny</button>
      <button class="btn" data-action="fill-all">Vylosovat celý týden</button>
      <button class="btn ghost" data-action="clear">Vyčistit</button>
    </div>
  </div>
  ${planned.length ? `<p class="muted">Průměrně na oběd: <b>${avg('kcal')} kcal</b> · <b>${avg('p')} g</b> bílkovin · ${avg('c')} g sacharidů · ${avg('f')} g tuků</p>` : ''}
  <div class="week">
  ${DAYS.map((d, i) => {
    const r = st.plan[i] && getRecipe(st.plan[i]);
    return `<div class="day">
      <div class="day-name">${d}</div>
      ${r ? `<div class="day-recipe" data-action="open" data-id="${r.id}">
          ${thumb(r, 'mini')}
          <div><h3>${esc(r.name)}</h3><div class="meta">${esc(r.cuisine)} · ${r.time} min · ${r.kcal} kcal · ${r.p} g B</div></div>
        </div>
        <div class="day-actions">
          <button class="icon" title="Jiný recept" data-action="reroll" data-day="${i}">🎲</button>
          <button class="icon" title="Vybrat ručně" data-action="pick" data-day="${i}">✎</button>
          <button class="icon" title="Odebrat" data-action="unplan" data-day="${i}">✕</button>
        </div>`
      : `<button class="day-empty" data-action="pick" data-day="${i}">+ Vybrat oběd</button>
         <div class="day-actions"><button class="icon" title="Náhodně" data-action="reroll" data-day="${i}">🎲</button></div>`}
    </div>`;
  }).join('')}
  </div>
  ${planned.length ? `<div class="center"><button class="btn primary big" data-action="tab" data-tab="shop">🛒 Na nákupní seznam (${planned.length} obědů)</button></div>` : ''}`;
}

function viewShop() {
  const st = S();
  const items = shoppingList();
  if (!items.length) return `<div class="empty big">Nejdřív si naplánuj týden 📅<br><button class="btn primary" data-action="tab" data-tab="week">Plán týdne</button></div>`;
  const buyItems = items.filter((i) => i.category !== 'spiz');
  const pantry = items.filter((i) => i.category === 'spiz');
  const shopOrder = [...st.settings.shops, 'Kdekoli'];
  const byShop = groupBy(buyItems, (i) => i.shop);
  const total = buyItems.reduce((a, i) => a + (i.price || 0), 0);
  const saving = buyItems.reduce((a, i) => a + i.saving, 0);
  const onDeal = buyItems.filter((i) => i.deal).length;
  const left = buyItems.filter((i) => !st.checked[i.key]).length;
  const u = (i) => unitLabel(i.unit);
  const row = (i) => {
    const others = i.offers.filter((o) => o !== i.deal).slice(0, 3);
    return `<li class="${st.checked[i.key] ? 'done' : ''}">
      <label class="check"><input type="checkbox" data-action="check" data-key="${esc(i.key)}" ${st.checked[i.key] ? 'checked' : ''}>
        <span class="iname">${esc(i.name)}${i.deal ? ` <span class="deal">AKCE</span>` : ''}</span></label>
      <span class="amt">${fmtAmount(i.buy, i.unit, i.label)}</span>
      <span class="price">${i.price != null ? (i.deal ? '<b>' + kc(i.price) + '</b>' : '~' + kc(i.price)) : '–'}</span>
      ${i.category !== 'spiz' ? `<select class="shop-sel" data-action="shop" data-key="${esc(i.key)}">${shopOrder.map((s) => {
        const o = i.offers.find((x) => x.shop === s);
        return `<option value="${s}" ${s === i.shop ? 'selected' : ''}>${s}${o ? ` · ${kc(o.cost)}` : ''}</option>`;
      }).join('')}</select>` : ''}
      ${i.deal ? `<div class="deal-info">🏷️ <a href="${esc(i.deal.url || '#')}" target="_blank" rel="noopener">${esc(i.deal.title)}</a> · ${i.deal.packs && i.deal.packs > 1 ? `<b>${i.deal.packs}×</b> ` : ''}${esc(i.deal.pack)} za ${num(i.deal.packPrice)} Kč (= ${num(i.deal.price)} Kč/${u(i)})${fmtValid(i.deal) ? ' · ' + fmtValid(i.deal) : ''}${i.deal.note ? ` · <b>${esc(i.deal.note)}</b>` : ''}${i.regular ? ` · běžně ~${num(i.regular)} Kč/${u(i)}` : ''}</div>` : ''}
      ${others.length ? `<div class="deal-info alt">Jinde v akci: ${others.map((o) => `${o.shop} ${kc(o.cost)}`).join(' · ')}</div>` : ''}
      ${!i.deal && i.category !== 'spiz' && i.catalogId ? `<div class="deal-info alt">Tento týden bez akce, cena je odhad.</div>` : ''}
    </li>`;
  };
  const section = (title, its, cls = '') => {
    const byCat = groupBy(its, (i) => i.category);
    const sum = its.reduce((a, i) => a + (i.price || 0), 0);
    const nDeals = its.filter((i) => i.deal).length;
    return `<section class="shop-block ${cls}"><h3>${esc(title)} <span class="muted">${pol(its.length)}${nDeals ? ` · ${nDeals} v akci` : ''}${cls ? '' : ` · <b>${kc(sum)}</b>`}</span></h3>
      ${Object.keys(CATEGORIES).filter((c) => byCat[c]).map((c) => `<h4>${CATEGORIES[c]}</h4><ul>${byCat[c].sort((a, b) => a.name.localeCompare(b.name, 'cs')).map(row).join('')}</ul>`).join('')}
    </section>`;
  };
  const shopsUsed = shopOrder.filter((s) => byShop[s]);
  const upd = dealsUpdated ? new Date(dealsUpdated).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;
  return `
  <div class="toolbar">
    <h2>Nákupní seznam</h2>
    <div class="row">
      <button class="btn primary" data-action="copy">📋 Kopírovat do mobilu</button>
      <button class="btn ghost" data-action="reset-shops">Nejlevnější obchody</button>
      <button class="btn ghost" data-action="uncheck">Odškrtnout vše</button>
    </div>
  </div>
  <div class="shop-summary">
    ${shopsUsed.map((s) => `<div><span>${s}</span><b>${kc(byShop[s].reduce((a, i) => a + (i.price || 0), 0))}</b><small>${pol(byShop[s].length)}</small></div>`).join('')}
    <div class="total"><span>Celkem</span><b>${kc(total)}</b><small>${onDeal} v akci${saving >= 1 ? ` · ušetříš ~${kc(saving)}` : ''}</small></div>
  </div>
  <p class="muted small">Pro ${st.settings.portions} osoby · zbývá koupit <b>${left}</b> z ${buyItems.length} položek.
    ${upd ? `Akce z Kupi.cz, aktualizováno ${upd}. Ceny „~“ jsou odhad běžné ceny.` : 'Akce zatím nejsou stažené, ceny jsou jen odhad.'}
    Každá položka je v obchodě, kde je nejlevnější. Co není v akci, je přiřazené k obchodu, kam jdeš stejně. Obchod můžeš u položky změnit.</p>
  ${shopsUsed.map((s) => section(s, byShop[s])).join('')}
  ${pantry.length ? section('Spíž: zkontroluj, jestli máš doma', pantry, 'pantry') : ''}`;
}

function viewSettings() {
  const s = S().settings;
  return `
  <h2>Nastavení</h2>
  <form class="settings" id="settings">
    <label>Počet porcí<input type="number" min="1" max="8" name="portions" value="${s.portions}"></label>
    <label>Obchody (oddělené čárkou)<input name="shops" value="${esc(s.shops.join(', '))}"></label>
    <label>Co nejíme (AI tyto suroviny nikdy nepoužije)<textarea name="avoid" rows="3">${esc(s.avoid)}</textarea></label>
    <label>Co máme rádi<textarea name="likes" rows="2">${esc(s.likes)}</textarea></label>
    <fieldset>
      <legend>✨ Gemini (generování receptů, zdarma)</legend>
      <p class="muted">Klíč získáš na <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> (stačí osobní Google účet). Ukládá se jen v tomto prohlížeči.</p>
      <label>API klíč<input type="password" name="geminiKey" value="${esc(s.geminiKey)}" autocomplete="off"></label>
      <label>Model (auto = zkouší postupně dostupné modely)<input name="geminiModel" value="${esc(s.geminiModel)}"></label>
    </fieldset>
    <fieldset>
      <legend>📷 Fotky jídel</legend>
      <p class="muted">Fotky se berou zdarma a bez klíče z Openverse (Creative Commons), jsou jen ilustrační. Pokud máš starší Pexels klíč, můžeš ho zadat.</p>
      <label>Pexels klíč (nepovinné)<input type="password" name="pexelsKey" value="${esc(s.pexelsKey)}" autocomplete="off"></label>
    </fieldset>
    <div class="row"><button class="btn primary" type="submit">Uložit</button>
    <button class="btn ghost" type="button" data-action="unhide">Obnovit skryté recepty (${S().hidden.length})</button></div>
  </form>`;
}

function viewModal() {
  const r = getRecipe(view.modal);
  if (!r) return '';
  const st = S();
  const factor = st.settings.portions / (r.servings || 2);
  const fav = st.favs.includes(r.id);
  return `<div class="overlay" data-action="close-bg"><div class="modal" role="dialog">
    <button class="close" data-action="close">✕</button>
    ${thumb(r, 'hero')}
    ${imgOf(r)?.credit ? `<div class="credit">Foto: <a href="${esc(imgOf(r).link || '#')}" target="_blank" rel="noopener">${esc(imgOf(r).credit)}</a> · ilustrační <button class="link" data-action="reimg" data-id="${r.id}">jiná fotka</button></div>` : ''}
    <div class="modal-body">
      <div class="meta">${esc(r.cuisine)} · ${r.time} min · ${r.source === 'ai' ? '✨ vymyšleno AI' : 'základní recept'}</div>
      <h2>${r.emoji} ${esc(r.name)}</h2>
      <div class="macro-row">
        <div><b>${r.kcal}</b><span>kcal</span></div><div><b>${r.p} g</b><span>bílkoviny</span></div>
        <div><b>${r.c} g</b><span>sacharidy</span></div><div><b>${r.f} g</b><span>tuky</span></div>
      </div>
      <p class="muted small">Makra na 1 porci, orientačně.</p>
      <div class="cols">
        <div><h3>Suroviny <span class="muted">(${st.settings.portions} porce)</span></h3>
          <ul class="ing">${r.ingredients.map((i) => `<li><span>${esc(i.name)}</span><span>${fmtAmount(i.amount * factor, i.unit, i.label)}</span></li>`).join('')}</ul></div>
        <div><h3>Postup</h3><ol class="steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>
      </div>
      <h3>Přidat do plánu</h3>
      <div class="days-pick">${DAYS_SHORT.map((d, i) => `<button class="chip ${st.plan[i] === r.id ? 'on' : ''}" data-action="plan" data-id="${r.id}" data-day="${i}">${d}</button>`).join('')}</div>
      <div class="row modal-actions">
        <button class="btn" data-action="fav" data-id="${r.id}">${fav ? '♥ V oblíbených' : '♡ Do oblíbených'}</button>
        <button class="btn ghost" data-action="hide" data-id="${r.id}">🚫 Tohle nechci</button>
        ${r.source === 'ai' ? `<button class="btn ghost" data-action="delete" data-id="${r.id}">🗑 Smazat</button>` : ''}
      </div>
    </div></div></div>`;
}

// ---------- render ----------
function render() {
  const main = document.getElementById('main');
  const views = { recipes: viewRecipes, week: viewWeek, shop: viewShop, settings: viewSettings };
  main.innerHTML = views[view.tab]();
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === view.tab && b.closest('nav')));
  const planned = S().plan.filter(Boolean).length;
  document.querySelectorAll('.badge-week').forEach((b) => (b.textContent = planned ? planned : ''));
  document.getElementById('modal-root').innerHTML = view.modal ? viewModal() : '';
  document.body.classList.toggle('noscroll', !!view.modal);
}
function renderGrid() {
  const grid = document.getElementById('grid');
  if (grid) grid.innerHTML = filtered().map(recipeCard).join('') || '<p class="empty">Nic nenalezeno.</p>';
}
subscribe(render);

// ---------- události ----------
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action, id = el.dataset.id, day = +el.dataset.day;
  if (a === 'close-bg' && e.target !== el) return;
  if (a === 'check' || a === 'shop') return; // řeší change
  e.stopPropagation();
  switch (a) {
    case 'signin': syncApi?.signIn(); break;
    case 'signout': if (confirm('Odhlásit? Data zůstanou v tomto zařízení i v cloudu.')) syncApi?.signOut(); break;
    case 'tab': view.tab = el.dataset.tab; view.modal = null; if (view.tab !== 'recipes') view.pickDay = null; render(); scrollTo(0, 0); break;
    case 'open':
      if (view.pickDay != null) { const d = view.pickDay; view.pickDay = null; view.tab = 'week'; update((s) => { s.plan[d] = id; }); toast(`Přidáno na ${DAYS[d]}`); }
      else { view.modal = id; render(); }
      break;
    case 'close': case 'close-bg': view.modal = null; render(); break;
    case 'fav': update((s) => { s.favs = s.favs.includes(id) ? s.favs.filter((x) => x !== id) : [...s.favs, id]; }); break;
    case 'hide': update((s) => { s.hidden.push(id); s.plan = s.plan.map((x) => (x === id ? null : x)); }); view.modal = null; render(); toast('Recept skryt'); break;
    case 'delete': update((s) => { s.aiRecipes = s.aiRecipes.filter((r) => r.id !== id); s.plan = s.plan.map((x) => (x === id ? null : x)); }); view.modal = null; render(); break;
    case 'reimg': update((s) => { s.imgSkip = s.imgSkip || {}; s.imgSkip[id] = (s.imgSkip[id] || 0) + 1; delete s.images[id]; }); break;
    case 'unhide': update((s) => { s.hidden = []; }); break;
    case 'plan': update((s) => { s.plan[day] = s.plan[day] === id ? null : id; }); toast(`${DAYS[day]}: ${getRecipe(id).name}`); break;
    case 'toggle': view[el.dataset.k] = !view[el.dataset.k]; render(); break;
    case 'set': view[el.dataset.k] = view[el.dataset.k] === el.dataset.v ? '' : el.dataset.v; render(); break;
    case 'pick': view.pickDay = day; view.tab = 'recipes'; render(); scrollTo(0, 0); break;
    case 'cancel-pick': view.pickDay = null; view.tab = 'week'; render(); break;
    case 'reroll': update((s) => {
      const prev = s.plan[day - 1] && getRecipe(s.plan[day - 1]);
      s.plan[day] = pickRandom(s.plan.filter(Boolean), prev?.protein, s.plan.filter(Boolean).map((x) => getRecipe(x)?.cuisine));
    }); break;
    case 'unplan': update((s) => { s.plan[day] = null; }); break;
    case 'fill': fillWeek(true); break;
    case 'fill-all': fillWeek(false); break;
    case 'clear': update((s) => { s.plan = Array(7).fill(null); s.checked = {}; }); break;
    case 'uncheck': update((s) => { s.checked = {}; }); break;
    case 'reset-shops': update((s) => { s.shopOverride = {}; }); toast('Vše přiřazeno k nejlevnějším obchodům'); break;
    case 'copy':
      try { await navigator.clipboard.writeText(listAsText(shoppingList())); toast('Zkopírováno. Vlož si to do Poznámek nebo pošli zprávou.'); }
      catch { toast('Kopírování se nepovedlo'); }
      break;
    case 'gen-toggle': view.gen.open = !view.gen.open; render(); break;
    case 'generate': {
      const g = view.gen;
      g.ing = document.getElementById('gen-ing').value; g.cuisine = document.getElementById('gen-cuisine').value; g.count = +document.getElementById('gen-count').value;
      g.busy = true; g.err = ''; render();
      try {
        const recipes = await generateRecipes({ settings: S().settings, count: g.count, ingredients: g.ing, cuisine: g.cuisine, existingNames: allRecipes().map((r) => r.name) });
        update((s) => { s.aiRecipes = [...recipes, ...s.aiRecipes]; });
        view.aiOnly = false; view.q = ''; view.cuisine = ''; view.protein = '';
        toast(`Nové recepty: ${recipes.length} ✨`);
      } catch (err) { g.err = err.message; }
      g.busy = false; render();
      break;
    }
  }
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'f-protein') { view.protein = el.value; render(); return; }
  if (el.id === 'f-cuisine') { view.cuisine = el.value; render(); return; }
  if (el.dataset.action === 'check') update((s) => { s.checked[el.dataset.key] = el.checked; });
  if (el.dataset.action === 'shop') update((s) => { s.shopOverride[el.dataset.key] = el.value; });
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') { view.q = e.target.value; renderGrid(); }
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'settings') return;
  e.preventDefault();
  const f = new FormData(e.target);
  update((s) => {
    const portions = Math.max(1, Math.min(8, +f.get('portions') || 2));
    s.settings = { ...s.settings, portions, shops: f.get('shops').split(',').map((x) => x.trim()).filter(Boolean), avoid: f.get('avoid'), likes: f.get('likes'), geminiKey: f.get('geminiKey').trim(), geminiModel: f.get('geminiModel').trim() || 'auto', pexelsKey: f.get('pexelsKey').trim() };
    // po změně klíče zkus fotky znovu
    for (const k in s.images) if (!s.images[k]) delete s.images[k];
  });
  toast('Uloženo');
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && view.modal) { view.modal = null; render(); } });

// ---------- synchronizace (Firebase) ----------
let syncApi = null;
function renderSync(st) {
  const el = document.getElementById('sync');
  if (!el) return;
  if (!st || st.status === 'off') { el.innerHTML = `<button class="btn small" data-action="signin">☁️ Přihlásit a sdílet</button>`; return; }
  const icon = { loading: '⏳', saving: '↻', ok: '✓', error: '⚠️' }[st.status] || '';
  const tip = st.status === 'error' ? st.msg : st.status === 'ok' ? `Synchronizováno · ${st.user?.email}` : 'Synchronizuji…';
  el.innerHTML = `<button class="sync-pill ${st.status}" data-action="signout" title="${esc(tip)} (klikni pro odhlášení)">
    ${st.user?.photo ? `<img src="${esc(st.user.photo)}" alt="" referrerpolicy="no-referrer">` : '👤'}<span>${icon}</span></button>
    ${st.status === 'error' ? `<span class="sync-err">${esc(st.msg)}</span>` : ''}`;
}
renderSync(null);
import('./sync.js').then((m) => { syncApi = m; m.initSync(renderSync); })
  .catch((e) => { console.warn('Synchronizace nedostupná', e); document.getElementById('sync').innerHTML = '<span class="sync-err" title="Bez připojení – data se ukládají jen v tomto zařízení">offline</span>'; });

render();
