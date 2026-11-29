import { CATALOG, CATEGORIES, PROTEINS, RARE, RARE_WORDS } from './catalog.js';
import { SEED } from './seed.js';
import { getState, update, subscribe } from './store.js';
import { generateRecipes, parseRecipe, adaptRecipe, importRecipeUrl, estimateNutrition, readNutritionLabel, estimateFromPhoto, suggestNextMeal } from './ai.js';
import { initDiary, setDiarySync, viewDiary, viewDiaryModal, diaryAction, diaryInput, diaryChange, diaryModalOpen, diaryKeydown, closeDiaryModal } from './diary.js';
import { TIPS, HOW } from './tips.js';
import { VERSION } from './version.js';
import { ACTIVITY, GOALS, LUNCH_SHARE, dailyKcal, lunchKcal, personFactor, recipeFactor, pregWeekNow, trimester, anyPregnant, pregnancyWarnings } from './nutrition.js';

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

const view = { tab: 'recipes', q: '', cuisine: '', protein: '', favOnly: false, aiOnly: false, modal: null, pickDay: null, double: false, cook: null, tipsQ: '', own: { open: false, busy: false, err: '', text: '', url: '', q: '', webBusy: false, webErr: '' }, adapt: { busy: false, err: '' }, gen: { open: false, busy: false, err: '', ing: '', cuisine: '', count: 4 } };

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

// Bez fotek (z bezplatných zdrojů byly často nepřesné): emoji jídla na barevném pozadí podle druhu masa.
const PROTEIN_COLORS = { 'kuře': ['#f6b44b', '#e8762d'], 'hovězí': ['#d9534f', '#8e2c2c'], 'vepřové': ['#f08c7a', '#c4554a'], 'krůtí': ['#e7c06a', '#b8862f'],
  'krevety': ['#ff9f8a', '#e0583f'], 'ryba': ['#6fb7d9', '#2f7ea8'], 'vejce': ['#f3d45c', '#d9a520'], 'vege': ['#8fcf6b', '#4a9a3a'] };
const thumb = (r, cls = '') => { const [a, b] = PROTEIN_COLORS[r.protein] || PROTEIN_COLORS.vege; return `<div class="thumb ${cls}" style="background:linear-gradient(135deg, ${a}, ${b})"><span class="emoji">${r.emoji}</span></div>`; };

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), Math.max(2200, msg.length * 55));
}

// ---------- filtrování ----------
const PREP_BEFORE = /přes noc|den předem|o den dř[ií]v|předchozí den|večer předem/i;
const PREP_SAME = /nalož|marin/i;
const QUICK_MIN = 25;
const shortStep = (t) => { const s = t.split(/(?<=[.!?])\s/)[0]; return s.length > 90 ? s.slice(0, 88) + '…' : s; };
function prepNote(r) {
  const b = r.steps.find((x) => PREP_BEFORE.test(x));
  if (b) return { before: true, text: shortStep(b) };
  const m = r.steps.find((x) => PREP_SAME.test(x));
  return m ? { before: false, text: shortStep(m) } : null;
}
const usesFryer = (r) => r.steps.some((x) => /fritéz|air ?fryer/i.test(x));
const mainCuisine = (c) => String(c || '').split(/[\/,(]/)[0].trim();
function filtered() {
  const st = S();
  const terms = view.q.split(',').map((t) => norm(t.trim())).filter(Boolean);
  return allRecipes().filter((r) => {
    if (st.hidden.includes(r.id)) return false;
    if (view.favOnly && !st.favs.includes(r.id)) return false;
    if (view.aiOnly && r.source !== 'ai') return false;
    if (view.fryerOnly && !usesFryer(r)) return false;
    if (view.quickOnly && r.time > QUICK_MIN) return false;
    if (view.webOnly && r.source !== 'web') return false;
    if (view.protein && r.protein !== view.protein) return false;
    if (view.cuisine && mainCuisine(r.cuisine) !== view.cuisine) return false;
    if (terms.length) {
      const hay = norm(r.name + ' ' + r.cuisine + ' ' + r.ingredients.map((i) => i.name).join(' '));
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

// ---------- chuťový profil (učí se z toho, co v appce děláme) ----------
const rareCount = (r) => r.ingredients.filter((i) => RARE.has(i.catalogId) || RARE_WORDS.test(i.name)).length;
function tasteProfile() {
  const st = S();
  const score = (r) => (st.ratings[r.id] === 1 ? 3 : 0) + (st.favs.includes(r.id) ? 2 : 0) + Math.min(st.cooked[r.id] || 0, 5) * 2;
  const likedR = allRecipes().filter((r) => st.ratings[r.id] !== -1 && score(r) > 0).sort((a, b) => score(b) - score(a));
  const freq = {};
  likedR.forEach((r) => r.ingredients.forEach((i) => { if (i.category !== 'spiz') freq[i.name] = (freq[i.name] || 0) + score(r); }));
  const dislikedR = allRecipes().filter((r) => st.ratings[r.id] === -1 || st.hidden.includes(r.id));
  return {
    liked: likedR.map((r) => r.name + (st.cooked[r.id] ? ` (uvařeno ${st.cooked[r.id]}×)` : '')),
    likedIngredients: Object.entries(freq).sort((a, b) => b[1] - a[1]).map(([n]) => n),
    disliked: dislikedR.map((r) => r.name),
    replaced: Object.entries(st.replaced || {}).sort((a, b) => b[1] - a[1]).map(([n, c]) => (c > 1 ? `${n} (${c}×)` : n)),
  };
}

// ---------- plán ----------
const DAY_MS = 864e5;
const daysAgo = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / DAY_MS : Infinity);
// Losování: bez skrytých a „nechutnalo“, přednostně jídla, která nebyla v plánu poslední 3 týdny.
function pickRandom(exclude, prevProtein, usedCuisines, extra = () => true) {
  const st = S();
  const pool = allRecipes().filter((r) => !st.hidden.includes(r.id) && !exclude.includes(r.id) && st.ratings[r.id] !== -1 && extra(r));
  const fresh = pool.filter((r) => daysAgo(st.lastPlanned[r.id]) > 21);
  const use = fresh.length ? fresh : pool;
  if (!use.length) return null;
  const likedIng = new Set(tasteProfile().likedIngredients.slice(0, 15));
  const replaced = new Set(Object.keys(st.replaced || {}));
  const scored = use.map((r) => {
    const known = st.ratings[r.id] === 1 || st.favs.includes(r.id) || st.cooked[r.id];
    const likedHits = r.ingredients.filter((i) => likedIng.has(i.name)).length;
    const replacedHits = r.ingredients.filter((i) => replaced.has(i.name)).length;
    return { r, s: Math.random() + (r.protein !== prevProtein ? 1 : 0) + (usedCuisines.includes(r.cuisine) ? 0 : 0.6)
      + (st.favs.includes(r.id) ? 0.4 : 0) + (st.ratings[r.id] === 1 ? 0.8 : 0) + Math.min(st.cooked[r.id] || 0, 3) * 0.2
      + Math.min(likedHits * 0.15, 0.6) - replacedHits * 0.4 - (known ? 0 : rareCount(r) * 0.5) };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored[0].r.id;
}
// Jediné místo, které mění plán: hlídá zbytky (vaření na 2 dny) a historii „naposledy v plánu“.
function setDay(s, d, id, { double = false } = {}) {
  const old = s.plan[d];
  if (old && old !== id) {
    if (s.leftover[d + 1] && s.plan[d + 1] === old) { s.plan[d + 1] = null; s.leftover[d + 1] = false; }
    // jen přeházené při losování (ne opravdu uvařené) do historie nepočítáme
    if (daysAgo(s.lastPlanned[old]) < 2 && !s.plan.some((x, i) => i !== d && x === old)) delete s.lastPlanned[old];
  }
  s.plan[d] = id || null;
  s.leftover[d] = false;
  if (id) s.lastPlanned[id] = todayISO();
  if (id && double && d < 6) { setDay(s, d + 1, null); s.plan[d + 1] = id; s.leftover[d + 1] = true; }
}
function fillWeek(onlyEmpty = true) {
  update((s) => {
    if (!onlyEmpty) for (let i = 0; i < 7; i++) setDay(s, i, null);
    for (let i = 0; i < 7; i++) {
      if (s.plan[i]) continue;
      const prev = s.plan[i - 1] ? getRecipe(s.plan[i - 1]) : null;
      const used = s.plan.filter(Boolean).map((id) => getRecipe(id)?.cuisine);
      setDay(s, i, pickRandom(s.plan.filter(Boolean), prev?.protein, used));
    }
    s.checked = {};
  });
}
const isDoubleCook = (st, i) => !!(st.plan[i] && st.leftover[i + 1] && st.plan[i + 1] === st.plan[i]);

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
const portionsText = () => { const ppl = S().settings.people || []; return `pro ${ppl.length} ${ppl.length === 1 ? 'osobu' : ppl.length < 5 ? 'osoby' : 'osob'} (${ppl.map((p) => `${esc(p.name)} ~${lunchKcal(p)} kcal`).join(', ')})`; };
const pol = (n) => `${n} ${n === 1 ? 'položka' : n < 5 ? 'položky' : 'položek'}`;
const unitLabel = (unit) => (unit === 'g' ? 'kg' : unit === 'ml' ? 'l' : 'ks');
const costOf = (unit, buy, unitPrice) => (unitPrice == null ? null : unit === 'ks' ? buy * unitPrice : (buy / 1000) * unitPrice);
function fmtValid(d) {
  const f = (iso) => { const [, m, day] = iso.split('-'); return `${+day}. ${+m}.`; };
  if (d.validFrom && d.validFrom > todayISO()) return `od ${f(d.validFrom)}${d.validTo ? ` do ${f(d.validTo)}` : ''}`;
  return d.validTo ? `do ${f(d.validTo)}` : '';
}
// Suroviny, které jsou teď v akci v našich obchodech aspoň o 15 % levněji než obvykle (pro „Recepty z akcí“).
function dealItems() {
  const shops = S().settings.shops;
  const best = {};
  deals.forEach((d) => {
    const c = CATALOG[d.catalogId];
    if (!c || c.cat === 'spiz' || !shops.includes(d.shop)) return;
    if (d.validFrom && d.validFrom > todayISO()) return;
    if (d.price > c.price * 0.85) return;
    if (!best[d.catalogId] || d.price < best[d.catalogId].price) best[d.catalogId] = d;
  });
  return Object.values(best)
    .sort((a, b) => (CATALOG[a.catalogId].cat === 'maso' ? 0 : 1) - (CATALOG[b.catalogId].cat === 'maso' ? 0 : 1))
    .map((d) => `${CATALOG[d.catalogId].name} (${d.shop} ${num(d.price)} Kč/${unitLabel(CATALOG[d.catalogId].unit)})`);
}
function shoppingList() {
  const st = S();
  const map = new Map();
  st.plan.forEach((id, day) => {
    const r = id && getRecipe(id);
    if (!r) return;
    const factor = recipeFactor(st.settings.people, r);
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
    const home = !!st.atHome[it.key];
    const override = st.shopOverride[it.key];
    const deal = override ? it.offers.find((o) => o.shop === override) || null : it.offers[0] || null;
    const shop = override || deal?.shop || mainShop;
    const price = deal ? deal.cost : it.regularCost;
    const saving = deal && it.regularCost ? Math.max(0, it.regularCost - price) : 0;
    return { ...it, deal, shop, price, saving, home };
  });
}
const customAsItems = () => (S().customItems || []).map((c) => ({ key: 'c:' + c.id, customId: c.id, name: c.name, shop: c.shop || 'Kdekoli', category: 'vlastni', custom: true, price: null, saving: 0, offers: [] }));
function listAsText(items) {
  const order = [...Object.keys(CATEGORIES), 'vlastni'];
  items = [...items].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.name.localeCompare(b.name, 'cs'));
  const byShop = groupBy(items.filter((i) => !S().checked[i.key] && !i.home), (i) => (i.category === 'spiz' ? 'SPÍŽ (zkontroluj doma)' : i.shop));
  return Object.entries(byShop).map(([shop, its]) => `${shop.toUpperCase()}\n` + its.map((i) => i.custom ? `☐ ${i.name}` :
    `☐ ${i.name} – ${fmtAmount(i.buy, i.unit, i.label)}${i.deal ? ` · AKCE ${num(i.deal.price)} Kč/${unitLabel(i.unit)} (${i.deal.title}${i.deal.note ? ', ' + i.deal.note : ''}) ${fmtValid(i.deal)}` : ''}`).join('\n')).join('\n\n');
}
function groupBy(arr, fn) { return arr.reduce((o, x) => ((o[fn(x)] ||= []).push(x), o), {}); }

// ---------- views ----------
function recipeCard(r) {
  const fav = S().favs.includes(r.id);
  return `<article class="card" data-action="open" data-id="${r.id}">
    ${thumb(r)}
    <button class="fav ${fav ? 'on' : ''}" data-action="fav" data-id="${r.id}" title="Oblíbené">${fav ? '♥' : '♡'}</button>
    ${r.source === 'ai' ? '<span class="ai-badge">✨ AI</span>' : r.source === 'own' ? '<span class="ai-badge">📝 Vlastní</span>' : r.source === 'web' ? `<span class="ai-badge">🌐 ${esc(r.sourceSite || 'web')}</span>` : ''}
    <div class="card-body">
      <div class="meta">${esc(r.cuisine)} · ${r.time} min${usesFryer(r) ? ' · 🌀' : ''}${S().ratings[r.id] === 1 ? ' · 👍' : S().ratings[r.id] === -1 ? ' · 👎' : ''}</div>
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
      <div class="gen-buttons">
        <button class="btn primary" data-action="generate" ${g.busy ? 'disabled' : ''}>${g.busy ? '<span class="spin"></span> Vařím nápady…' : 'Vymyslet'}</button>
        <button class="btn" data-action="generate" data-deals="1" ${g.busy || !dealItems().length ? 'disabled' : ''} title="Recepty ze surovin, které jsou tento týden v akci">🏷️ Z akcí (${dealItems().length})</button>
      </div>
      ${g.err ? `<p class="err">${esc(g.err)}</p>` : ''}
    </div>` : ''}
  </section>
  <section class="gen own ${view.own.open ? 'open' : ''}">
    <button class="gen-toggle" data-action="own-toggle"><span>📝 Přidat recept</span><span class="muted">z webu, vlastní nebo nadiktovaný</span></button>
    ${view.own.open ? `<div class="own-form">
      <div class="web-import">
        <b>🌐 Ověřený recept z webu</b>
        <div class="inline">
          <input id="web-q" placeholder="Co hledáš? (např. kuře na paprice)" value="${esc(view.own.q)}">
          <button class="btn" data-action="web-search">🔍 Hledat</button>
        </div>
        <div class="inline">
          <input id="web-url" type="url" inputmode="url" placeholder="Vlož odkaz na recept" value="${esc(view.own.url)}">
          <button class="icon" data-action="web-paste" title="Vložit ze schránky">📋</button>
          <button class="btn primary" data-action="web-import" ${view.own.webBusy ? 'disabled' : ''}>${view.own.webBusy ? '<span class="spin"></span>' : 'Načíst'}</button>
        </div>
        <p class="muted small">Funguje s recepty.cz, toprecepty.cz, vareni.cz a dalšími. Hledá se na Googlu: otevři recept, zkopíruj odkaz a vlož ho sem. Gemini recept věrně převede a uloží i s odkazem na originál.</p>
        ${view.own.webErr ? `<p class="err">${esc(view.own.webErr)}</p>` : ''}
      </div>
      <div class="or"><span>nebo vlastní recept</span></div>
      <textarea id="own-text" rows="7" placeholder="Vlož nebo nadiktuj recept – suroviny a postup, klidně vlastními slovy. Např.: „Kuře na paprice, na dvě porce půl kila kuřecích prsou, jedna cibule…“">${esc(view.own.text)}</textarea>
      <div class="own-buttons">
        <button class="btn ${isDictating('own-text') ? 'rec' : ''}" data-action="dictate" data-target="own-text" ${view.own.busy ? 'disabled' : ''}>${isDictating('own-text') ? '⏹ Zastavit diktování' : '🎤 Diktovat'}</button>
        <button class="btn primary" data-action="own-parse" ${view.own.busy || isDictating('own-text') ? 'disabled' : ''}>${view.own.busy ? '<span class="spin"></span> Zpracovávám…' : 'Uložit recept'}</button>
      </div>
      ${isDictating('own-text') ? '<p class="muted small">🔴 Poslouchám… mluvte normálně, text se průběžně zapisuje. Interpunkci řešit nemusíte.</p>' : ''}
      ${dictation.hint && dictation.target === 'own-text' ? `<p class="muted small">${dictation.hint}</p>` : ''}
      ${view.own.err ? `<p class="err">${esc(view.own.err)}</p>` : ''}
    </div>` : ''}
  </section>
  <div class="filters">
    <input id="search" type="search" placeholder="Hledat jídlo nebo suroviny…" value="${esc(view.q)}">
    <div class="filter-row">
      <button class="chip ${view.favOnly ? 'on' : ''}" data-action="toggle" data-k="favOnly" title="Jen oblíbené">♥</button>
      <button class="chip ${view.aiOnly ? 'on' : ''}" data-action="toggle" data-k="aiOnly" title="Jen vymyšlené AI">✨ AI</button>
      <button class="chip ${view.webOnly ? 'on' : ''}" data-action="toggle" data-k="webOnly" title="Recepty z webu">🌐 Web</button>
      <button class="chip ${view.quickOnly ? 'on' : ''}" data-action="toggle" data-k="quickOnly" title="Do ${QUICK_MIN} minut">⚡ Rychlé</button>
      <button class="chip ${view.fryerOnly ? 'on' : ''}" data-action="toggle" data-k="fryerOnly" title="Jen recepty s horkovzdušnou fritézou">🌀 Fritéza</button>
      <select id="f-protein" class="fsel ${view.protein ? 'on' : ''}"><option value="">Maso: vše</option>${PROTEINS.filter((p) => allRecipes().some((r) => r.protein === p)).map((p) => `<option ${view.protein === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <select id="f-cuisine" class="fsel ${view.cuisine ? 'on' : ''}"><option value="">Kuchyně: vše</option>${cuisines.map((c) => `<option ${view.cuisine === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    </div>
  </div>
  <div class="grid" id="grid">${list.map(recipeCard).join('') || '<p class="empty">Nic nenalezeno. Zkus jiný filtr, nebo si nech vymyslet nové recepty ✨</p>'}</div>`;
}

function viewWeek() {
  const st = S();
  const planned = st.plan.map((id) => id && getRecipe(id)).filter(Boolean);
  const cookDays = st.plan.filter((id, i) => id && !st.leftover[i]).length;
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
  ${planned.length ? `<p class="muted">Průměrně na oběd: <b>${avg('kcal')} kcal</b> · <b>${avg('p')} g</b> bílkovin · ${avg('c')} g sacharidů · ${avg('f')} g tuků${cookDays < planned.length ? ` · vaříte ${cookDays}×, ${planned.length - cookDays}× zbytky` : ''}</p>` : ''}
  <div class="week">
  ${DAYS.map((d, i) => {
    const r = st.plan[i] && getRecipe(st.plan[i]);
    const left = r && st.leftover[i];
    const dbl = r && isDoubleCook(st, i);
    const prep = r && !left ? prepNote(r) : null;
    const nextR = st.plan[i + 1] && !st.leftover[i + 1] ? getRecipe(st.plan[i + 1]) : null;
    const tomorrow = nextR ? prepNote(nextR) : null;
    const tags = [
      left ? `<div class="tag">🍱 Zbytky z ${DAYS[i - 1].toLowerCase()}</div>` : dbl ? '<div class="tag">📦 Uvařit dvojitou dávku</div>' : '',
      prep && (!prep.before || i === 0) ? `<div class="tag prep">⏰ ${prep.before ? 'Den předem' : 'Začni dřív'}: ${esc(prep.text)}</div>` : '',
      tomorrow?.before ? `<div class="tag prep">⏰ Na zítra (${esc(nextR.name)}): ${esc(tomorrow.text)}</div>` : '',
    ].join('');
    return `<div class="day ${left ? 'leftover' : ''}">
      <div class="day-name">${d}</div>
      ${r ? `<div class="day-recipe" data-action="open" data-id="${r.id}">
          ${thumb(r, 'mini')}
          <div>${tags}<h3>${esc(r.name)}</h3><div class="meta">${esc(r.cuisine)} · ${left ? 'jen ohřát' : r.time + ' min'} · ${r.kcal} kcal · ${r.p} g B</div></div>
        </div>
        <div class="day-actions">
          ${left ? '' : `<button class="icon" title="Vařit" data-action="cook" data-id="${r.id}" data-day="${i}">👨‍🍳</button>`}
          ${left ? '' : `<button class="icon" title="Dnes nemám čas – vyměnit za jídlo do ${QUICK_MIN} min" data-action="quick" data-day="${i}">⚡</button>`}
          <button class="icon" title="Jiný recept" data-action="reroll" data-day="${i}">🎲</button>
          <button class="icon" title="Vybrat ručně" data-action="pick" data-day="${i}">✎</button>
          <button class="icon" title="Odebrat" data-action="unplan" data-day="${i}">✕</button>
        </div>`
      : `<button class="day-empty" data-action="pick" data-day="${i}">+ Vybrat oběd</button>
         <div class="day-actions"><button class="icon" title="Náhodně" data-action="reroll" data-day="${i}">🎲</button></div>`}
    </div>`;
  }).join('')}
  </div>
  ${planned.length ? `<div class="center"><button class="btn primary big" data-action="tab" data-tab="shop">🛒 Na nákupní seznam (${planned.length} obědů)</button></div>` : ''}
  ${statsHtml()}`;
}
// ---------- měsíční přehled ----------
function monthStats(ym) {
  const st = S();
  const cooked = (st.history || []).filter((h) => h.d.startsWith(ym)).map((h) => getRecipe(h.id)).filter(Boolean);
  const counts = {};
  cooked.forEach((r) => { counts[r.name] = (counts[r.name] || 0) + 1; });
  const sp = (st.spend || {})[ym] || { spent: 0, saved: 0 };
  return {
    cooked: cooked.length,
    top: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3),
    protein: cooked.length ? Math.round(cooked.reduce((a, r) => a + r.p, 0) / cooked.length) : 0,
    kcal: cooked.length ? Math.round(cooked.reduce((a, r) => a + r.kcal, 0) / cooked.length) : 0,
    spent: sp.spent, saved: sp.saved,
  };
}
function statsHtml() {
  const now = new Date();
  const ym = todayISO().slice(0, 7);
  const prevYm = new Date(now.getFullYear(), now.getMonth() - 1, 15).toISOString().slice(0, 7);
  const a = monthStats(ym), b = monthStats(prevYm);
  const monthName = now.toLocaleDateString('cs-CZ', { month: 'long' });
  const cmp = (x, y, unit = '') => (y ? ` <span class="muted">(minule ${Math.round(y).toLocaleString('cs-CZ')}${unit})</span>` : '');
  return `<section class="stats">
    <h3>📊 ${monthName.charAt(0).toUpperCase() + monthName.slice(1)} v číslech</h3>
    <div class="stat-grid">
      <div><b>${a.cooked}</b><span>uvařených obědů${cmp(a.cooked, b.cooked)}</span></div>
      <div><b>${kc(a.spent)}</b><span>nakoupeno (odškrtnuté)${cmp(a.spent, b.spent, ' Kč')}</span></div>
      <div><b>${kc(a.saved)}</b><span>ušetřeno díky akcím${cmp(a.saved, b.saved, ' Kč')}</span></div>
      <div><b>${a.protein ? a.protein + ' g' : '–'}</b><span>bílkovin průměrně na oběd${a.kcal ? ` · ${a.kcal} kcal` : ''}</span></div>
    </div>
    ${a.top.length ? `<p class="muted small">Nejčastěji: ${a.top.map(([n, c]) => `${esc(n)} (${c}×)`).join(', ')}</p>` : ''}
    <p class="muted small">Počítá se z jídel dovařených přes „✓ Hotovo“ v režimu vaření a z položek odškrtnutých v nákupu.</p>
  </section>`;
}

function viewShop() {
  const st = S();
  const recipeItems = shoppingList();
  const custom = customAsItems();
  const shopOrder = [...st.settings.shops, 'Kdekoli'];
  const addForm = `<div class="add-custom">
      <input id="custom-name" placeholder="Přidat vlastní položku (mléko, pečivo…)" autocomplete="off">
      <select id="custom-shop">${shopOrder.map((s) => `<option>${s}</option>`).join('')}</select>
      <button class="btn primary" data-action="add-custom">Přidat</button>
    </div>`;
  if (!recipeItems.length && !custom.length) return `<h2>Nákupní seznam</h2>${addForm}<div class="empty big">Nejdřív si naplánuj týden 📅<br><button class="btn primary" data-action="tab" data-tab="week">Plán týdne</button></div>`;
  const home = recipeItems.filter((i) => i.home);
  const items = recipeItems.filter((i) => !i.home);
  const buyItems = [...items.filter((i) => i.category !== 'spiz'), ...custom];
  const pantry = items.filter((i) => i.category === 'spiz');
  const byShop = groupBy(buyItems, (i) => i.shop);
  const priced = buyItems.filter((i) => !i.custom);
  const total = priced.reduce((a, i) => a + (i.price || 0), 0);
  const saving = priced.reduce((a, i) => a + i.saving, 0);
  const onDeal = priced.filter((i) => i.deal).length;
  const left = buyItems.filter((i) => !st.checked[i.key]).length;
  const u = (i) => unitLabel(i.unit);
  const CATS = { ...CATEGORIES, vlastni: 'Vlastní položky' };
  const row = (i) => {
    if (i.custom) return `<li class="custom ${st.checked[i.key] ? 'done' : ''}">
      <label class="check"><input type="checkbox" data-action="check" data-key="${esc(i.key)}" ${st.checked[i.key] ? 'checked' : ''}><span class="iname">${esc(i.name)}</span></label>
      <button class="icon small" title="Smazat" data-action="del-custom" data-id="${esc(i.customId)}">✕</button></li>`;
    const others = i.offers.filter((o) => o !== i.deal).slice(0, 3);
    return `<li class="${st.checked[i.key] ? 'done' : ''}">
      <label class="check"><input type="checkbox" data-action="check" data-key="${esc(i.key)}" ${st.checked[i.key] ? 'checked' : ''}>
        <span class="iname">${esc(i.name)}${i.deal ? ` <span class="deal">AKCE</span>` : ''}</span></label>
      <span class="amt">${fmtAmount(i.buy, i.unit, i.label)}</span>
      <span class="price">${i.price != null ? (i.deal ? '<b>' + kc(i.price) + '</b>' : '~' + kc(i.price)) : '–'}</span>
      <span class="row-tools">
        ${i.category !== 'spiz' ? `<select class="shop-sel" data-action="shop" data-key="${esc(i.key)}">${shopOrder.map((s) => {
          const o = i.offers.find((x) => x.shop === s);
          return `<option value="${s}" ${s === i.shop ? 'selected' : ''}>${s}${o ? ` · ${kc(o.cost)}` : ''}</option>`;
        }).join('')}</select>` : ''}
        <button class="icon small" title="Mám doma – nekupovat (zapamatuje se)" data-action="home" data-key="${esc(i.key)}">🏠</button>
      </span>
      ${i.deal ? `<div class="deal-info">🏷️ <a href="${esc(i.deal.url || '#')}" target="_blank" rel="noopener">${esc(i.deal.title)}</a> · ${i.deal.packs && i.deal.packs > 1 ? `<b>${i.deal.packs}×</b> ` : ''}${esc(i.deal.pack)} za ${num(i.deal.packPrice)} Kč (= ${num(i.deal.price)} Kč/${u(i)})${fmtValid(i.deal) ? ' · ' + fmtValid(i.deal) : ''}${i.deal.note ? ` · <b>${esc(i.deal.note)}</b>` : ''}${i.regular ? ` · běžně ~${num(i.regular)} Kč/${u(i)}` : ''}</div>` : ''}
      ${others.length ? `<div class="deal-info alt">Jinde v akci: ${others.map((o) => `${o.shop} ${kc(o.cost)}`).join(' · ')}</div>` : ''}
      ${!i.deal && i.category !== 'spiz' && i.catalogId ? `<div class="deal-info alt">Tento týden bez akce, cena je odhad.</div>` : ''}
    </li>`;
  };
  const section = (title, its, cls = '') => {
    const byCat = groupBy(its, (i) => i.category);
    const sum = its.reduce((a, i) => a + (i.price || 0), 0);
    const nDeals = its.filter((i) => i.deal).length;
    return `<section class="shop-block ${cls}"><h3>${esc(title)} <span class="muted">${pol(its.length)}${nDeals ? ` · ${nDeals} v akci` : ''}${cls || !sum ? '' : ` · <b>${kc(sum)}</b>`}</span></h3>
      ${Object.keys(CATS).filter((c) => byCat[c]).map((c) => `<h4>${CATS[c]}</h4><ul>${byCat[c].sort((a, b) => a.name.localeCompare(b.name, 'cs')).map(row).join('')}</ul>`).join('')}
    </section>`;
  };
  const shopsUsed = shopOrder.filter((s) => byShop[s]);
  const upd = dealsUpdated ? new Date(dealsUpdated).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;
  return `
  <div class="toolbar">
    <h2>Nákupní seznam</h2>
    <div class="row">
      <button class="btn primary" data-action="copy">📋 Kopírovat</button>
      <button class="btn ghost" data-action="reset-shops">Nejlevnější obchody</button>
      <button class="btn ghost" data-action="uncheck">Odškrtnout vše</button>
    </div>
  </div>
  <div class="shop-summary">
    ${shopsUsed.map((s) => `<div><span>${s}</span><b>${kc(byShop[s].reduce((a, i) => a + (i.price || 0), 0))}</b><small>${pol(byShop[s].length)}</small></div>`).join('')}
    <div class="total"><span>Celkem</span><b>${kc(total)}</b><small>${onDeal} v akci${saving >= 1 ? ` · ušetříš ~${kc(saving)}` : ''}</small></div>
  </div>
  ${addForm}
  <p class="muted small">Nákup ${portionsText()} · zbývá koupit <b>${left}</b> z ${buyItems.length} položek.
    ${upd ? `Akce z Kupi.cz, aktualizováno ${upd}. Ceny „~“ jsou odhad běžné ceny.` : 'Akce zatím nejsou stažené, ceny jsou jen odhad.'}
    🏠 = mám doma (příště se nebude nabízet).</p>
  ${shopsUsed.map((s) => section(s, byShop[s])).join('')}
  ${pantry.length ? section('Spíž: zkontroluj, jestli máš doma', pantry, 'pantry') : ''}
  ${home.length ? `<section class="shop-block pantry"><h3>🏠 Máte doma <span class="muted">${pol(home.length)} · nekupuje se</span></h3>
    <div class="home-list">${home.map((i) => `<button class="chip small" data-action="home" data-key="${esc(i.key)}" title="Vrátit do nákupu">${esc(i.name)} ↩</button>`).join('')}</div></section>` : ''}`;
}

function tipCard(t) {
  return `<div class="tip">
    <h3>${esc(t.name)}</h3>
    ${t.ways.length ? `<ul class="ways">${t.ways.map((w) => `<li>
      <span class="how">${HOW[w.m] || w.m}</span>
      <span class="wdetail">${w.temp ? `<b>${esc(w.temp)}</b> · ` : ''}${esc(w.time)}${w.note ? ` <span class="muted">(${esc(w.note)})</span>` : ''}</span>
      ${w.min ? `<button class="icon small" title="Spustit časovač ${w.min} min" data-action="timer" data-min="${w.min}" data-label="${esc(t.name)}">⏱</button>` : ''}
    </li>`).join('')}</ul>` : ''}
    ${t.tip ? `<p class="tip-text">${esc(t.tip)}</p>` : ''}
  </div>`;
}
function viewTips() {
  const q = norm(view.tipsQ.trim());
  const cats = TIPS.map((c) => ({ ...c, items: c.items.filter((t) => !q || norm(t.name + ' ' + t.tip + ' ' + c.cat).includes(q)) })).filter((c) => c.items.length);
  return `
  <h2>💡 Rádce v kuchyni</h2>
  <p class="muted small">Orientační časy a teploty. Záleží na velikosti kusů a na konkrétní troubě či fritéze. ⏱ spustí časovač.</p>
  <input id="tips-search" type="search" class="tips-search" placeholder="Hledat (brambory, steak, rýže…)" value="${esc(view.tipsQ)}">
  <nav class="tips-jump">${cats.map((c) => `<a href="#tip-${norm(c.cat).replace(/\W+/g, '-')}" class="chip small">${c.emoji} ${esc(c.cat)}</a>`).join('')}</nav>
  <div id="tips-list">${cats.map((c) => `<section class="tip-cat" id="tip-${norm(c.cat).replace(/\W+/g, '-')}"><h3 class="tip-cat-title">${c.emoji} ${esc(c.cat)}</h3>
    <div class="tip-grid">${c.items.map(tipCard).join('')}</div></section>`).join('') || '<p class="empty">Nic nenalezeno.</p>'}</div>`;
}

function viewSettings() {
  const s = S().settings;
  return `
  <h2>Nastavení</h2>
  <form class="settings" id="settings">
    <fieldset>
      <legend>🍽️ Kdo jí a jak velké porce</legend>
      <p class="muted">Z údajů se spočítá denní příjem a cíl na oběd (${Math.round(LUNCH_SHARE * 100)} % dne). Každý recept se pak přepočítá tak, aby porce odpovídala – u lehčího jídla víc, u vydatného méně. Orientační výpočet, nenahrazuje lékaře.</p>
      <div class="people">${(s.people || []).map((p, i) => {
        const w = pregWeekNow(p);
        return `<div class="person-card">
        <div class="pc-row"><input name="pname-${i}" value="${esc(p.name)}" placeholder="Jméno" class="pc-name">
          ${(s.people || []).length > 1 ? `<button type="button" class="icon small" data-action="person-del" data-i="${i}" title="Odebrat">✕</button>` : ''}</div>
        <div class="pc-grid">
          <label>Pohlaví<select name="psex-${i}"><option value="m" ${p.sex !== 'f' ? 'selected' : ''}>muž</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>žena</option></select></label>
          <label>Věk<input type="number" name="page-${i}" value="${esc(p.age)}" min="10" max="100" inputmode="numeric"></label>
          <label>Výška cm<input type="number" name="ph-${i}" value="${esc(p.height)}" min="100" max="230" inputmode="numeric"></label>
          <label>Váha kg<input type="number" name="pw-${i}" value="${esc(p.weight)}" min="30" max="250" step="0.5" inputmode="decimal"></label>
        </div>
        <label>Aktivita<select name="pact-${i}">${ACTIVITY.map((a) => `<option value="${a.v}" ${+p.activity === a.v ? 'selected' : ''}>${a.label}</option>`).join('')}</select></label>
        <label>Cíl<select name="pgoal-${i}">${Object.entries(GOALS).map(([k, g]) => `<option value="${k}" ${p.goal === k ? 'selected' : ''}>${g.label}</option>`).join('')}</select></label>
        ${p.sex === 'f' ? `<label class="toggle"><input type="checkbox" name="ppreg-${i}" ${p.preg ? 'checked' : ''}> 🤰 Těhotná${p.preg ? ` – teď ${w ?? '?'}. týden (${trimester(w) || '?'}. trimestr)` : ''}</label>
          ${p.preg ? `<label>Týden těhotenství (dnes)<input type="number" name="pweek-${i}" value="${w ?? ''}" min="1" max="42" inputmode="numeric"></label>` : ''}` : ''}
        <label>Vlastní cíl kcal na oběd (nepovinné)<input type="number" name="plunch-${i}" value="${esc(p.lunchKcal || '')}" placeholder="automaticky" inputmode="numeric"></label>
        <p class="pc-sum">Denně ≈ <b>${dailyKcal(p).toLocaleString('cs-CZ')} kcal</b> · oběd ≈ <b>${lunchKcal(p)} kcal</b>${w != null ? ` <span class="muted">(těhotenství: bez deficitu${trimester(w) > 1 ? ', + energie navíc' : ''})</span>` : ''}</p>
      </div>`; }).join('')}</div>
      <button type="button" class="btn ghost small" data-action="person-add">+ Přidat osobu</button>
    </fieldset>
    <label>Obchody (oddělené čárkou)<input name="shops" value="${esc(s.shops.join(', '))}"></label>
    <label>Kde nakupujete (město, pro výběr surovin)<input name="city" value="${esc(s.city || '')}" placeholder="např. vaše město"></label>
    <label>Co nejíme (AI tyto suroviny nikdy nepoužije)<textarea class="autosize" name="avoid" rows="3">${esc(s.avoid)}</textarea></label>
    <label>Co máme rádi<textarea class="autosize" name="likes" rows="2">${esc(s.likes)}</textarea></label>
    <label>Vybavení kuchyně (AI podle toho píše postup)<textarea class="autosize" name="equipment" rows="2">${esc(s.equipment || '')}</textarea></label>
    <fieldset>
      <legend>✨ Gemini (generování receptů, zdarma)</legend>
      <p class="muted">Klíč získáš na <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> (stačí osobní Google účet). Po přihlášení se uloží do vašeho sdíleného cloudu, takže ho na dalších zařízeních nemusíte zadávat znovu.</p>
      <label>API klíč<input type="password" name="geminiKey" value="${esc(s.geminiKey)}" autocomplete="off"></label>
      <label>Model (auto = zkouší postupně dostupné modely)<input name="geminiModel" value="${esc(s.geminiModel)}"></label>
    </fieldset>
    <fieldset>
      <legend>🧠 Co appka ví o vašich chutích</legend>
      ${(() => {
        const t = tasteProfile();
        const li = (label, arr) => `<p><b>${label}:</b> ${arr.length ? esc(arr.slice(0, 10).join(', ')) : '<span class="muted">zatím nic</span>'}</p>`;
        return `<p class="muted">Učí se z hodnocení 👍👎, oblíbených ♥, uvařených jídel (tlačítko „Hotovo“ v režimu vaření), skrytých receptů a surovin, které nahrazujete ⇄. Gemini to dostává s každým požadavkem a losování týdne podle toho vybírá.</p>
          ${li('Chutná vám', t.liked)}${li('Oblíbené suroviny', t.likedIngredients)}${li('Nechutná / skryté', t.disliked)}${li('Často nahrazujete', t.replaced)}`;
      })()}
    </fieldset>
    <p class="version-line">Wok'n'Roll · <b>verze ${VERSION.n}</b> · ${new Date(VERSION.date.replace(' ', 'T')).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
      <button type="button" class="btn ghost small" data-action="check-update">🔄 Zkontrolovat aktualizaci</button></p>
    <div class="row"><button class="btn primary" type="submit">Uložit</button>
    <button class="btn ghost" type="button" data-action="unhide">Obnovit skryté recepty (${S().hidden.length})</button></div>
  </form>`;
}

function viewModal() {
  const r = getRecipe(view.modal);
  if (!r) return '';
  const st = S();
  const factor = recipeFactor(st.settings.people, r);
  const fav = st.favs.includes(r.id);
  const rating = st.ratings[r.id];
  return `<div class="overlay" data-action="close-bg"><div class="modal" role="dialog">
    <div class="grabber" aria-hidden="true"></div>
    <button class="close" data-action="close">✕</button>
    ${thumb(r, 'hero')}
    <div class="modal-body">
      <div class="meta">${esc(r.cuisine)} · ${r.time} min${usesFryer(r) ? ' · 🌀 horkovzdušná fritéza' : ''} · ${r.source === 'ai' ? '✨ vymyšleno AI' : r.source === 'own' ? '📝 vlastní recept' : r.source === 'web' ? `🌐 recept z <a href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">${esc(r.sourceSite)}</a>` : 'základní recept'}</div>
      <h2>${r.emoji} ${esc(r.name)}</h2>
      ${r.sourceUrl ? `<a class="btn ghost small source-link" href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">🌐 Otevřít originál na ${esc(r.sourceSite)} (s fotkou)</a>` : ''}
      ${r.changeNote ? `<div class="change-note">✏️ <b>Upraveno:</b> ${esc(r.changeNote)}</div>` : ''}
      <div class="macro-row">
        <div><b>${r.kcal}</b><span>kcal</span></div><div><b>${r.p} g</b><span>bílkoviny</span></div>
        <div><b>${r.c} g</b><span>sacharidy</span></div><div><b>${r.f} g</b><span>tuky</span></div>
      </div>
      <p class="muted small">Makra na 1 běžnou porci receptu, orientačně.</p>
      <div class="person-portions">${(st.settings.people || []).map((p) => { const f = personFactor(p, r); return `<div><b>${esc(p.name)}</b><span>${num(f)}× porce ≈ ${Math.round(r.kcal * f)} kcal · ${Math.round(r.p * f)} g bílkovin</span></div>`; }).join('')}</div>
      ${anyPregnant(st.settings.people) && pregnancyWarnings(r).length ? `<div class="preg-note">🤰 <b>Pro těhotnou:</b><ul>${pregnancyWarnings(r).map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
      <button class="btn primary big wide" data-action="cook" data-id="${r.id}">👨‍🍳 Začít vařit</button>
      <div class="cols">
        <div><h3>Suroviny <span class="muted">· ${portionsText()}</span></h3>
          <ul class="ing">${r.ingredients.map((i, idx) => `<li><span>${esc(i.name)}</span><span class="ing-right">${fmtAmount(i.amount * factor, i.unit, i.label)}<button class="icon small subst" title="Nemám / nechci – nahradit" data-action="subst" data-id="${r.id}" data-i="${idx}" ${view.adapt.busy ? 'disabled' : ''}>⇄</button></span></li>`).join('')}</ul>
          <div class="adapt">
            <input id="adapt-text" placeholder="Upravit recept… (např. bez rýže, s bramborami)" ${view.adapt.busy ? 'disabled' : ''}>
            <button class="btn" data-action="adapt" data-id="${r.id}" ${view.adapt.busy ? 'disabled' : ''}>${view.adapt.busy ? '<span class="spin dark"></span>' : '✏️ Upravit'}</button>
          </div>
          ${view.adapt.err ? `<p class="err">${esc(view.adapt.err)}</p>` : ''}
          ${view.adapt.busy ? '<p class="muted small">Gemini upravuje recept…</p>' : ''}</div>
        <div><h3>Postup</h3><ol class="steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>
      </div>
      <h3>Přidat do plánu</h3>
      <label class="toggle"><input type="checkbox" id="double-toggle" ${view.double ? 'checked' : ''}> 📦 Uvařit na 2 dny (druhý den zbytky)</label>
      <div class="days-pick">${DAYS_SHORT.map((d, i) => `<button class="chip ${st.plan[i] === r.id ? 'on' : ''}" data-action="plan" data-id="${r.id}" data-day="${i}">${d}${st.plan[i] === r.id && st.leftover[i] ? ' 🍱' : ''}</button>`).join('')}</div>
      <h3>Jak vám chutnalo?</h3>
      <div class="row">
        <button class="chip ${rating === 1 ? 'on' : ''}" data-action="rate" data-id="${r.id}" data-v="1">👍 Chutnalo</button>
        <button class="chip ${rating === -1 ? 'on' : ''}" data-action="rate" data-id="${r.id}" data-v="-1">👎 Nechutnalo</button>
      </div>
      <p class="muted small">Co chutnalo, se bude losovat častěji. Co nechutnalo, už se nevylosuje. Gemini se podle toho učí.</p>
      <div class="row modal-actions">
        <button class="btn" data-action="fav" data-id="${r.id}">${fav ? '♥ V oblíbených' : '♡ Do oblíbených'}</button>
        <button class="btn ghost" data-action="hide" data-id="${r.id}">🚫 Tohle nechci</button>
        ${r.source !== 'seed' ? `<button class="btn ghost" data-action="delete" data-id="${r.id}">🗑 Smazat</button>` : ''}
      </div>
    </div></div></div>`;
}

// ---------- režim vaření ----------
const timers = []; // {id, label, end, done}
let wakeLock = null;
let audioCtx = null;
function minutesIn(step) {
  const out = [];
  const re = /(\d+)(?:\s*[–-]\s*(\d+))?\s*(minut|min|hodin|hod)/gi;
  let m;
  while ((m = re.exec(step))) {
    const n = +(m[2] || m[1]) * (/^ho/i.test(m[3]) ? 60 : 1);
    if (n > 0 && n <= 240 && !out.includes(n)) out.push(n);
  }
  return out;
}
function viewCook() {
  const c = view.cook;
  const r = c && getRecipe(c.id);
  if (!r) return '';
  const factor = recipeFactor(S().settings.people, r) * c.factor;
  const step = r.steps[c.step];
  const mins = minutesIn(step);
  return `<div class="cook">
    <div class="cook-top">
      <button class="icon" data-action="cook-close" title="Zavřít">✕</button>
      <div class="cook-title">${r.emoji} ${esc(r.name)}${c.factor > 1 ? ' <span class="tag">📦 dvojitá dávka</span>' : ''}</div>
      <button class="icon" data-action="cook-ing" title="Suroviny">📝</button>
    </div>
    ${anyPregnant(S().settings.people) && pregnancyWarnings(r).length ? `<div class="preg-note small">🤰 ${pregnancyWarnings(r).map(esc).join(' ')}</div>` : ''}
    ${c.showIng ? `<ul class="ing cook-ing">${r.ingredients.map((i) => `<li><span>${esc(i.name)}</span><span>${fmtAmount(i.amount * factor, i.unit, i.label)}</span></li>`).join('')}</ul>` : ''}
    <div class="cook-progress">${r.steps.map((_, i) => `<span class="${i < c.step ? 'past' : i === c.step ? 'now' : ''}"></span>`).join('')}</div>
    <div class="cook-step">
      <div class="muted">Krok ${c.step + 1} z ${r.steps.length}</div>
      <p>${esc(step)}</p>
      ${mins.map((m) => `<button class="btn big" data-action="timer" data-min="${m}" data-label="Krok ${c.step + 1}">⏱ Spustit ${m} min</button>`).join('')}
    </div>
    <div id="cook-timers">${timersHtml()}</div>
    <div class="cook-nav">
      <button class="btn big" data-action="cook-step" data-v="-1" ${c.step === 0 ? 'disabled' : ''}>◀ Zpět</button>
      ${c.step < r.steps.length - 1 ? `<button class="btn primary big" data-action="cook-step" data-v="1">Další ▶</button>`
        : `<button class="btn primary big" data-action="cook-done">✓ Hotovo, dobrou chuť!</button>`}
    </div>
  </div>`;
}
function timersHtml() {
  return timers.map((t) => {
    const left = Math.max(0, Math.round((t.end - Date.now()) / 1000));
    return `<div class="timer ${t.done ? 'done' : ''}"><span>${esc(t.label)}</span><b>${t.done ? 'Hotovo!' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</b><button class="icon small" data-action="timer-del" data-id="${t.id}">✕</button></div>`;
  }).join('');
}
function beep() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.4, 0.8].forEach((t) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.3, audioCtx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.3);
      o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.3);
    });
  } catch {}
  navigator.vibrate?.([300, 150, 300]);
}
function updateTimers() {
  const el = document.getElementById('cook-timers');
  if (el) el.innerHTML = timersHtml();
  const bar = document.getElementById('timer-bar');
  if (bar) { bar.innerHTML = view.cook ? '' : timersHtml(); bar.classList.toggle('show', !view.cook && timers.length > 0); }
}
setInterval(() => {
  if (!timers.length) return;
  timers.forEach((t) => { if (!t.done && Date.now() >= t.end) { t.done = true; beep(); toast(`⏱ ${t.label}: čas vypršel!`); } });
  updateTimers();
}, 1000);
async function setWakeLock(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && view.cook) setWakeLock(true); });

// ---------- render ----------
function render() {
  const main = document.getElementById('main');
  const views = { recipes: viewRecipes, week: viewWeek, shop: viewShop, diary: viewDiary, tips: viewTips, settings: viewSettings };
  main.innerHTML = views[view.tab]();
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === view.tab && b.closest('nav')));
  const planned = S().plan.filter(Boolean).length;
  document.querySelectorAll('.badge-week').forEach((b) => (b.textContent = planned ? planned : ''));
  document.getElementById('modal-root').innerHTML = view.cook ? viewCook() : view.modal ? viewModal() : diaryModalOpen() ? viewDiaryModal() : '';
  document.body.classList.toggle('noscroll', !!(view.modal || view.cook || diaryModalOpen()));
  updateTimers();
  document.querySelectorAll('textarea.autosize').forEach(autosize);
}
// Textové pole tak vysoké, aby byl vidět celý text bez scrollování.
function autosize(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; }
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
  if (a === 'd-close-bg' && e.target !== el) return;
  e.stopPropagation();
  if (a.startsWith('d-')) { await diaryAction(a, el); return; }
  switch (a) {
    case 'signin': syncApi?.signIn(); break;
    case 'signout': if (confirm('Odhlásit? Data zůstanou v tomto zařízení i v cloudu.')) syncApi?.signOut(); break;
    case 'tab': view.tab = el.dataset.tab; view.modal = null; if (view.tab !== 'recipes') view.pickDay = null; render(); scrollTo(0, 0); break;
    case 'open':
      if (view.pickDay != null) { const d = view.pickDay; view.pickDay = null; view.tab = 'week'; update((s) => setDay(s, d, id)); toast(`Přidáno na ${DAYS[d]}`); }
      else { view.modal = id; render(); }
      break;
    case 'close-bg': if (document.getElementById('adapt-text')?.value || view.adapt.busy) break; // nesmazat rozepsané
    // fallthrough
    case 'close': view.modal = null; render(); break;
    case 'fav': update((s) => { s.favs = s.favs.includes(id) ? s.favs.filter((x) => x !== id) : [...s.favs, id]; }); break;
    case 'hide': update((s) => { s.hidden.push(id); s.plan.forEach((x, i) => { if (x === id) setDay(s, i, null); }); }); view.modal = null; render(); toast('Recept skryt'); break;
    case 'delete': update((s) => { s.aiRecipes = s.aiRecipes.filter((r) => r.id !== id); s.plan.forEach((x, i) => { if (x === id) setDay(s, i, null); }); }); view.modal = null; render(); break;
    case 'unhide': update((s) => { s.hidden = []; }); break;
    case 'plan': {
      const removing = S().plan[day] === id;
      update((s) => setDay(s, day, removing ? null : id, { double: view.double }));
      toast(removing ? `${DAYS[day]}: odebráno` : `${DAYS[day]}${view.double && day < 6 ? ` + ${DAYS[day + 1].toLowerCase()} (zbytky)` : ''}: ${getRecipe(id).name}`);
      break;
    }
    case 'rate': update((s) => { const v = +el.dataset.v; if (s.ratings[id] === v) delete s.ratings[id]; else s.ratings[id] = v; }); break;
    case 'cook': {
      const d = el.dataset.day != null ? +el.dataset.day : S().plan.findIndex((x, i) => x === id && !S().leftover[i]);
      view.cook = { id, step: 0, factor: d >= 0 && isDoubleCook(S(), d) ? 2 : 1, showIng: true };
      view.modal = null; setWakeLock(true); render(); break;
    }
    case 'cook-close': view.cook = null; setWakeLock(false); render(); break;
    case 'cook-ing': view.cook.showIng = !view.cook.showIng; render(); break;
    case 'cook-step': view.cook.step += +el.dataset.v; view.cook.showIng = false; render(); break;
    case 'cook-done': { const cid = view.cook.id; update((s) => { s.cooked[cid] = (s.cooked[cid] || 0) + 1; s.history.push({ d: todayISO(), id: cid }); if (s.history.length > 400) s.history.splice(0, s.history.length - 400); }, { silent: true }); view.cook = null; setWakeLock(false); view.modal = cid; render(); toast('Dobrou chuť! Ohodnoťte, jak chutnalo 👇'); break; }
    case 'timer': {
      try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); } catch {}
      timers.push({ id: String(Date.now()), label: `${el.dataset.label} · ${el.dataset.min} min`, end: Date.now() + +el.dataset.min * 60000, done: false });
      updateTimers(); toast(`⏱ Časovač ${el.dataset.min} min spuštěn`); break;
    }
    case 'timer-del': timers.splice(timers.findIndex((t) => t.id === id), 1); updateTimers(); break;
    case 'add-custom': addCustom(); break;
    case 'check-update': {
      toast('Kontroluji…');
      try {
        const txt = await (await fetch('js/version.js', { cache: 'no-store' })).text();
        const n = +(txt.match(/n:\s*(\d+)/) || [])[1];
        if (n > VERSION.n) { toast(`Načítám verzi ${n}…`); await Promise.all(APP_FILES.map((f) => fetch(f, { cache: 'reload' }).catch(() => {}))); location.reload(); }
        else toast(`✓ Máte nejnovější verzi ${VERSION.n}`);
      } catch { toast('Nejde ověřit – jste offline?'); }
      break;
    }
    case 'person-add': update((s) => { s.settings.people = [...(s.settings.people || []), { id: `osoba${Date.now().toString(36)}`, name: '', sex: 'f', age: 30, height: 170, weight: 70, activity: 1.35, goal: 'keep' }]; s.settings.portions = s.settings.people.length; }); break;
    case 'person-del': update((s) => { s.settings.people.splice(+el.dataset.i, 1); s.settings.portions = s.settings.people.length; }); break;
    case 'own-toggle': view.own.open = !view.own.open; if (!view.own.open) stopDictation(); render(); break;
    case 'web-search': {
      const q = (document.getElementById('web-q').value || '').trim();
      view.own.q = q;
      const sites = ['recepty.cz', 'toprecepty.cz', 'vareni.cz', 'kuchynelidlu.cz', 'labuznik.cz'].map((x) => `site:${x}`).join(' OR ');
      window.open(`https://www.google.com/search?q=${encodeURIComponent(`${q || 'fit oběd'} recept (${sites})`)}`, '_blank', 'noopener');
      break;
    }
    case 'web-paste':
      try { const t = (await navigator.clipboard.readText()).trim(); document.getElementById('web-url').value = t; view.own.url = t; }
      catch { toast('Schránku nejde přečíst – vlož odkaz podržením prstu v poli'); }
      break;
    case 'web-import': {
      const o = view.own;
      o.url = document.getElementById('web-url').value.trim();
      o.q = document.getElementById('web-q').value;
      let u; try { u = new URL(o.url); } catch { o.webErr = 'Vlož celý odkaz na recept (začíná https://).'; render(); break; }
      o.webBusy = true; o.webErr = ''; render();
      try {
        const rec = await importRecipeUrl({ settings: S().settings, url: u.href });
        update((s) => { s.aiRecipes = [rec, ...s.aiRecipes]; });
        o.url = ''; view.modal = rec.id; toast(`🌐 Uloženo z ${rec.sourceSite}`);
      } catch (err) { o.webErr = err.message; }
      o.webBusy = false; render();
      break;
    }
    case 'dictate': { const t = el.dataset.target || 'own-text'; isDictating(t) ? stopDictation() : startDictation(t); break; }
    case 'own-parse': {
      const o = view.own;
      stopDictation();
      o.text = document.getElementById('own-text').value.trim();
      if (o.text.length < 20) { o.err = 'Vlož prosím celý recept (suroviny a postup).'; render(); break; }
      o.busy = true; o.err = ''; render();
      try {
        const rec = await parseRecipe({ settings: S().settings, text: o.text });
        update((s) => { s.aiRecipes = [rec, ...s.aiRecipes]; });
        o.text = ''; o.open = false; view.modal = rec.id; toast('Recept uložen 📝');
      } catch (err) { o.err = err.message; }
      o.busy = false; render();
      break;
    }
    case 'subst': {
      const r = getRecipe(id);
      const ing = r.ingredients[+el.dataset.i];
      update((s) => { s.replaced[ing.name] = (s.replaced[ing.name] || 0) + 1; }, { silent: true });
      await doAdapt(r, `Nemám / nechci surovinu „${ing.name}“. Nahraď ji něčím vhodným a běžně dostupným (případně ji vynech, pokud není potřeba).`);
      break;
    }
    case 'adapt': {
      const text = document.getElementById('adapt-text').value.trim();
      if (!text) { document.getElementById('adapt-text').focus(); break; }
      await doAdapt(getRecipe(id), text);
      break;
    }
    case 'del-custom': update((s) => { s.customItems = s.customItems.filter((c) => c.id !== id); delete s.checked['c:' + id]; }); break;
    case 'home': update((s) => { const k = el.dataset.key; if (s.atHome[k]) delete s.atHome[k]; else s.atHome[k] = true; }); break;
    case 'toggle': view[el.dataset.k] = !view[el.dataset.k]; render(); break;
    case 'set': view[el.dataset.k] = view[el.dataset.k] === el.dataset.v ? '' : el.dataset.v; render(); break;
    case 'pick': view.pickDay = day; view.tab = 'recipes'; render(); scrollTo(0, 0); break;
    case 'cancel-pick': view.pickDay = null; view.tab = 'week'; render(); break;
    case 'reroll': update((s) => {
      const prev = s.plan[day - 1] && getRecipe(s.plan[day - 1]);
      setDay(s, day, pickRandom(s.plan.filter(Boolean), prev?.protein, s.plan.filter(Boolean).map((x) => getRecipe(x)?.cuisine)));
    }); break;
    case 'unplan': update((s) => setDay(s, day, null)); break;
    case 'quick': {
      let picked = null;
      update((s) => {
        const prev = s.plan[day - 1] && getRecipe(s.plan[day - 1]);
        picked = pickRandom(s.plan.filter(Boolean), prev?.protein, [], (r) => r.time <= QUICK_MIN);
        if (picked) setDay(s, day, picked);
      });
      toast(picked ? `⚡ ${DAYS[day]}: ${getRecipe(picked).name} (${getRecipe(picked).time} min)` : 'Žádné další rychlé jídlo nemám – nech si vymyslet nové ✨');
      break;
    }
    case 'fill': fillWeek(true); break;
    case 'fill-all': fillWeek(false); break;
    case 'clear': update((s) => { for (let i = 0; i < 7; i++) setDay(s, i, null); s.checked = {}; }); break;
    case 'uncheck': update((s) => { s.customItems = s.customItems.filter((c) => !s.checked['c:' + c.id]); s.checked = {}; }); break;
    case 'reset-shops': update((s) => { s.shopOverride = {}; }); toast('Vše přiřazeno k nejlevnějším obchodům'); break;
    case 'copy':
      try { await navigator.clipboard.writeText(listAsText([...shoppingList(), ...customAsItems()])); toast('Zkopírováno. Vlož si to do Poznámek nebo pošli zprávou.'); }
      catch { toast('Kopírování se nepovedlo'); }
      break;
    case 'gen-toggle': view.gen.open = !view.gen.open; render(); break;
    case 'generate': {
      const g = view.gen;
      const fromDeals = !!el.dataset.deals;
      g.ing = document.getElementById('gen-ing').value; g.cuisine = document.getElementById('gen-cuisine').value; g.count = +document.getElementById('gen-count').value;
      g.busy = true; g.err = ''; render();
      try {
        const st = S();
        const recipes = await generateRecipes({ settings: st.settings, count: g.count, ingredients: g.ing, cuisine: g.cuisine, existingNames: allRecipes().map((r) => r.name), dealItems: fromDeals ? dealItems() : [], taste: tasteProfile() });
        update((s) => { s.aiRecipes = [...recipes, ...s.aiRecipes]; });
        view.aiOnly = false; view.q = ''; view.cuisine = ''; view.protein = '';
        toast(`Nové recepty: ${recipes.length} ${fromDeals ? '🏷️' : '✨'}`);
      } catch (err) { g.err = err.message; }
      g.busy = false; render();
      break;
    }
  }
});

// Co se v receptu změnilo: porovnáme suroviny (spolehlivé) a přidáme vysvětlení od Gemini.
function describeChanges(oldR, newR) {
  const key = (i) => norm(i.name);
  const oldMap = new Map(oldR.ingredients.map((i) => [key(i), i]));
  const newMap = new Map(newR.ingredients.map((i) => [key(i), i]));
  const removed = oldR.ingredients.filter((i) => !newMap.has(key(i))).map((i) => i.name);
  const added = newR.ingredients.filter((i) => !oldMap.has(key(i))).map((i) => i.name);
  let diff;
  if (removed.length === 1 && added.length === 1) diff = `${removed[0]} → ${added[0]}`;
  else diff = [removed.length ? `Odebráno: ${removed.join(', ')}` : '', added.length ? `Přidáno: ${added.join(', ')}` : ''].filter(Boolean).join(' · ');
  const ai = newR.changes && newR.changes.length < 300 ? newR.changes : '';
  return ai ? (diff && !ai.includes(added[0] || '§') ? `${ai} (${diff})` : ai) : diff || 'Upraveno množství nebo postup';
}
// Upravený recept: u vlastních/AI receptů nahradí původní, u základních vznikne nová varianta.
// V plánu se původní recept vymění za upravený.
async function doAdapt(r, instruction) {
  view.adapt = { busy: true, err: '' }; render();
  try {
    const n = await adaptRecipe({ settings: S().settings, recipe: r, instruction });
    n.changeNote = describeChanges(r, n);
    delete n.changes;
    update((s) => {
      const i = s.aiRecipes.findIndex((x) => x.id === r.id);
      if (r.source !== 'seed' && i >= 0) s.aiRecipes[i] = n; else s.aiRecipes.unshift(n);
      s.plan = s.plan.map((x) => (x === r.id ? n.id : x));
      if (s.plan.includes(n.id)) s.lastPlanned[n.id] = todayISO();
      if (s.ratings[r.id]) s.ratings[n.id] = s.ratings[r.id];
      if (s.favs.includes(r.id)) s.favs.push(n.id);
    });
    view.modal = n.id;
    toast(`✏️ ${n.changeNote}`);
  } catch (e) { view.adapt.err = e.message; }
  view.adapt.busy = false; render();
}
// ---------- diktování (Web Speech API; v Safari přes systémové rozpoznávání řeči) ----------
// Diktování do libovolného textového pole (vlastní recept, deník). Text se zapisuje do pole s id `target`
// a vyvolá se událost input, takže si ho uloží stav appky.
const dictation = { on: false, rec: null, base: '', hint: '', target: 'own-text' };
export const isDictating = (target) => dictation.on && dictation.target === target;
function startDictation(target = 'own-text') {
  if (dictation.on) stopDictation();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ta = document.getElementById(target);
  dictation.target = target;
  if (!SR) {
    dictation.hint = '🎤 Tento prohlížeč diktování neumí. Klepněte do pole a použijte mikrofon na klávesnici (na iPhonu vpravo dole vedle mezerníku).';
    render(); document.getElementById(target)?.focus(); return;
  }
  const rec = new SR();
  rec.lang = 'cs-CZ';
  rec.continuous = true;
  rec.interimResults = true;
  dictation.base = ta?.value ? ta.value.replace(/\s*$/, ' ') : '';
  const write = (text) => {
    const el = document.getElementById(dictation.target);
    if (!el) return;
    el.value = text; el.scrollTop = el.scrollHeight;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  rec.onresult = (e) => {
    let finalText = '', interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t + ' '; else interim += t;
    }
    write(dictation.base + finalText + interim);
  };
  rec.onerror = (e) => {
    dictation.hint = e.error === 'not-allowed' || e.error === 'service-not-allowed'
      ? '🎤 Appka nemá přístup k mikrofonu. Povolte ho v nastavení prohlížeče, nebo použijte mikrofon na klávesnici.'
      : e.error === 'no-speech' ? '' : `🎤 Diktování se přerušilo (${e.error}). Zkuste znovu, nebo použijte mikrofon na klávesnici.`;
  };
  rec.onend = () => {
    // Safari občas samo skončí po pauze – pokud jsme nezastavili, pokračujeme
    if (dictation.on && dictation.rec === rec) {
      const el = document.getElementById(dictation.target);
      dictation.base = el ? el.value.replace(/\s*$/, ' ') : dictation.base;
      try { rec.start(); return; } catch {}
    }
    dictation.on = false; dictation.rec = null; render();
  };
  try { rec.start(); } catch (e) { dictation.hint = `🎤 Diktování nejde spustit: ${e.message}`; render(); return; }
  Object.assign(dictation, { on: true, rec, hint: '' });
  render();
}
function stopDictation() {
  if (!dictation.on) return;
  const r = dictation.rec;
  dictation.on = false; dictation.rec = null;
  try { r?.stop(); } catch {}
  render();
}

function addCustom() {
  const inp = document.getElementById('custom-name');
  const name = inp?.value.trim();
  if (!name) return inp?.focus();
  const shop = document.getElementById('custom-shop').value;
  update((s) => { s.customItems.push({ id: Date.now().toString(36), name, shop }); });
  setTimeout(() => document.getElementById('custom-name')?.focus(), 0);
}
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'd-photo') { diaryChange(e); return; }
  if (el.id === 'double-toggle') { view.double = el.checked; return; }
  if (/^(psex|ppreg)-/.test(el.name || '')) { document.querySelector('#settings [type=submit]')?.click(); return; }
  if (el.id === 'f-protein') { view.protein = el.value; render(); return; }
  if (el.id === 'f-cuisine') { view.cuisine = el.value; render(); return; }
  if (el.dataset.action === 'check') {
    const it = shoppingList().find((i) => i.key === el.dataset.key);
    update((s) => {
      s.checked[el.dataset.key] = el.checked;
      if (it && it.price) {
        const m = todayISO().slice(0, 7); const sign = el.checked ? 1 : -1;
        const cur = s.spend[m] || { spent: 0, saved: 0 };
        s.spend[m] = { spent: Math.max(0, cur.spent + sign * it.price), saved: Math.max(0, cur.saved + sign * (it.saving || 0)) };
      }
    });
  }
  if (el.dataset.action === 'shop') update((s) => { s.shopOverride[el.dataset.key] = el.value; });
});
document.addEventListener('input', (e) => {
  if (e.target.matches?.('textarea.autosize')) autosize(e.target);
  if (e.target.id === 'own-text') view.own.text = e.target.value;
  if (e.target.id === 'web-url') view.own.url = e.target.value;
  diaryInput(e);
  if (e.target.id === 'web-q') view.own.q = e.target.value;
  if (e.target.id === 'search') { view.q = e.target.value; renderGrid(); }
  if (e.target.id === 'tips-search') {
    view.tipsQ = e.target.value;
    const tmp = document.createElement('div'); tmp.innerHTML = viewTips();
    document.getElementById('tips-list').replaceWith(tmp.querySelector('#tips-list'));
    document.querySelector('.tips-jump').replaceWith(tmp.querySelector('.tips-jump'));
  }
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'settings') return;
  e.preventDefault();
  const f = new FormData(e.target);
  update((s) => {
    const people = (s.settings.people || []).map((p, i) => {
      const sex = f.get(`psex-${i}`) === 'f' ? 'f' : 'm';
      const preg = sex === 'f' && !!f.get(`ppreg-${i}`);
      const wk = +f.get(`pweek-${i}`);
      return {
        id: p.id || `osoba${Date.now().toString(36)}${i}`,
        name: (f.get(`pname-${i}`) || '').trim() || `Osoba ${i + 1}`, sex,
        age: +f.get(`page-${i}`) || p.age, height: +f.get(`ph-${i}`) || p.height, weight: +f.get(`pw-${i}`) || p.weight,
        activity: +f.get(`pact-${i}`) || p.activity, goal: f.get(`pgoal-${i}`) || p.goal,
        preg, ...(preg ? { pregWeek: wk || pregWeekNow(p) || 6, pregDate: todayISO() } : {}),
        ...(+f.get(`plunch-${i}`) ? { lunchKcal: +f.get(`plunch-${i}`) } : {}),
      };
    });
    const portions = people.length;
    s.settings = { ...s.settings, people, portions, shops: f.get('shops').split(',').map((x) => x.trim()).filter(Boolean), avoid: f.get('avoid'), likes: f.get('likes'), equipment: f.get('equipment'), city: (f.get('city') || '').trim(), geminiKey: f.get('geminiKey').trim(), geminiModel: f.get('geminiModel').trim() || 'auto' };
  });
  toast('Uloženo');
});
// Zavření detailu receptu tažením dolů (jako u listů v iOS). Funguje, když je detail odscrollovaný úplně nahoru.
const swipe = { y0: 0, dy: 0, active: false, el: null };
document.addEventListener('touchstart', (e) => {
  const m = e.target.closest('.modal');
  if (!m || m.scrollTop > 0 || e.touches.length !== 1) return;
  Object.assign(swipe, { y0: e.touches[0].clientY, dy: 0, active: true, el: m });
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!swipe.active) return;
  swipe.dy = e.touches[0].clientY - swipe.y0;
  if (swipe.dy <= 0 || swipe.el.scrollTop > 0) { swipe.el.style.transform = ''; if (swipe.dy < -5) swipe.active = false; return; }
  e.preventDefault(); // místo scrollování stránky táhneme detail
  swipe.el.style.transition = 'none';
  swipe.el.style.transform = `translateY(${swipe.dy}px)`;
  swipe.el.parentElement.style.background = `rgba(20, 12, 6, ${Math.max(0, 0.55 - swipe.dy / 600)})`;
}, { passive: false });
document.addEventListener('touchend', () => {
  if (!swipe.active) return;
  swipe.active = false;
  const m = swipe.el;
  m.style.transition = 'transform .2s ease';
  if (swipe.dy > 110) {
    m.style.transform = 'translateY(100%)';
    setTimeout(() => { if (diaryModalOpen()) closeDiaryModal(); view.modal = null; render(); }, 180);
  } else {
    m.style.transform = '';
    m.parentElement.style.background = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (diaryKeydown(e)) return;
  if (e.key === 'Enter' && e.target.id === 'custom-name') { e.preventDefault(); addCustom(); }
  if (e.key === 'Enter' && e.target.id === 'web-q') { e.preventDefault(); document.querySelector('[data-action=web-search]')?.click(); }
  if (e.key === 'Enter' && e.target.id === 'web-url') { e.preventDefault(); document.querySelector('[data-action=web-import]')?.click(); }
  if (e.key === 'Enter' && e.target.id === 'adapt-text') { e.preventDefault(); document.querySelector('[data-action=adapt]')?.click(); }
  if (e.key === 'Escape' && view.cook) { view.cook = null; setWakeLock(false); render(); }
  else if (e.key === 'Escape' && view.modal) { view.modal = null; render(); }
  else if (e.key === 'Escape' && diaryModalOpen()) { closeDiaryModal(); render(); }
});

// ---------- synchronizace (Firebase) ----------
let syncApi = null;
let lastSyncErr = '';
function renderSync(st) {
  const el = document.getElementById('sync');
  if (!el) return;
  if (st?.status === 'error' && st.msg !== lastSyncErr) toast(`⚠️ Neuloženo do cloudu: ${st.msg}`);
  lastSyncErr = st?.status === 'error' ? st.msg : '';
  if (!st || st.status === 'off') { el.innerHTML = `<button class="btn small" data-action="signin">☁️ Přihlásit a sdílet</button>`; return; }
  const icon = { loading: '⏳', saving: '↻', ok: '✓', error: '⚠️', offline: '📴' }[st.status] || '';
  const tip = st.status === 'error' ? st.msg : st.status === 'ok' ? `Synchronizováno · ${st.user?.email}` : st.status === 'offline' ? 'Offline – změny se uloží a odešlou po připojení' : 'Synchronizuji…';
  el.innerHTML = `<button class="sync-pill ${st.status}" data-action="signout" title="${esc(tip)} (klikni pro odhlášení)">
    ${st.user?.photo ? `<img src="${esc(st.user.photo)}" alt="" referrerpolicy="no-referrer">` : '👤'}<span>${icon}</span></button>
    ${st.status === 'error' ? `<span class="sync-err">${esc(st.msg)}</span>` : ''}`;
}
renderSync(null);
import('./sync.js').then((m) => { syncApi = m; setDiarySync(m); m.initSync((st) => { renderSync(st); if (st.status === 'ok' && view.tab === 'diary') render(); }); })
  .catch((e) => { console.warn('Synchronizace nedostupná', e); document.getElementById('sync').innerHTML = '<span class="sync-err" title="Bez připojení – data se ukládají jen v tomto zařízení">offline</span>'; });

// ---------- automatická aktualizace ----------
// GitHub Pages dovoluje prohlížeči držet soubory 10 minut. Při otevření appky zkontrolujeme, jestli je na webu
// novější verze (index.html má po každém nasazení nové Last-Modified), stáhneme čerstvé soubory a obnovíme.
const APP_FILES = ['index.html', 'css/app.css', 'js/app.js', 'js/ai.js', 'js/tips.js', 'js/nutrition.js', 'js/diary.js', 'js/version.js', 'js/store.js', 'js/sync.js', 'js/catalog.js', 'js/seed.js', 'js/firebase-config.js', 'data/deals.json', 'manifest.json'];
async function checkUpdate() {
  if (view.cook) return; // při vaření nerušit
  try {
    const r = await fetch('index.html', { method: 'HEAD', cache: 'no-store' });
    const ver = r.headers.get('last-modified') || r.headers.get('etag');
    if (!ver) return;
    let prev = null;
    try { prev = localStorage.getItem('woknroll-ver'); localStorage.setItem('woknroll-ver', ver); } catch { return; }
    if (!prev || prev === ver) return;
    await Promise.all(APP_FILES.map((f) => fetch(f, { cache: 'reload' }).catch(() => {})));
    location.reload();
  } catch {}
}
checkUpdate();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker', e));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });

initDiary({ S, update, render: () => render(), toast, esc, num, todayISO, getRecipe, rerenderIf: (tab) => { if (view.tab === tab) render(); },
  estimate: (text) => estimateNutrition({ settings: S().settings, text }),
  readLabel: (imageB64) => readNutritionLabel({ settings: S().settings, imageB64 }),
  photoEstimate: (imageB64, note) => estimateFromPhoto({ settings: S().settings, imageB64, note }),
  suggest: (o) => suggestNextMeal({ settings: S().settings, ...o }),
  isDictating: (t) => isDictating(t) });

document.getElementById('ver').textContent = `v${VERSION.n}`;
render();
window.addEventListener('resize', () => document.querySelectorAll('textarea.autosize').forEach(autosize));
