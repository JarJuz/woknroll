// Jádro appky: stav obrazovek, data receptů a akcí, plánování týdne, nákupní seznam, pomocné funkce.
import { CATALOG, CATEGORIES, RARE, RARE_WORDS } from './catalog.js';
import { SEED } from './seed.js';
import { getState, update } from './store.js';
import { lunchKcal, recipeFactor } from './nutrition.js';

export let renderFn = () => {};
export const setRender = (f) => { renderFn = f; };
export const render = () => renderFn();

export const DAYS = ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota', 'Neděle'];
export const DAYS_SHORT = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
export const CUISINES = ['Asijská (libovolná)', 'Japonská', 'Čínská', 'Thajská', 'Korejská', 'Vietnamská', 'Indická', 'Italská', 'Řecká', 'Turecká', 'Mexická', 'Středomořská', 'Americká', 'Česká (lehká)'];

// ---------- data ----------
export const seedRecipes = SEED.map((r) => ({
  ...r, source: 'seed', servings: 2,
  ingredients: r.ing.map(([id, amount]) => {
    const c = CATALOG[id];
    if (!c) console.warn('Neznámá surovina', id);
    return { catalogId: id, name: c.name, amount, unit: c.unit, label: c.label, category: c.cat };
  }),
}));

export let deals = [];
export let dealsUpdated = null;
// Dnešní datum podle místního času (toISOString je v UTC – po půlnoci by vracel včerejšek)
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
fetch('data/deals.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
  deals = (d.items || []).filter((x) => !x.validTo || x.validTo >= todayISO());
  dealsUpdated = d.updated;
  render();
}).catch(() => {});

export const S = () => getState();
export const allRecipes = () => [...S().aiRecipes, ...seedRecipes];
export const getRecipe = (id) => allRecipes().find((r) => r.id === id);

export const view = { tab: 'recipes', q: '', cuisine: '', protein: '', favOnly: false, aiOnly: false, modal: null, pickDay: null, double: false, cook: null, tipsQ: '', own: { open: false, busy: false, err: '', text: '', url: '', q: '', webBusy: false, webErr: '' }, adapt: { busy: false, err: '' }, gen: { open: false, busy: false, err: '', ing: '', cuisine: '', count: 4 } };

// ---------- helpers ----------
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const kc = (n) => `${Math.round(n).toLocaleString('cs-CZ')} Kč`;
export const num = (n) => (Math.round(n * 10) / 10).toLocaleString('cs-CZ');
export function fmtAmount(amount, unit, label) {
  if (unit === 'g') return amount >= 1000 ? `${num(amount / 1000)} kg` : `${Math.round(amount)} g`;
  if (unit === 'ml') return amount >= 1000 ? `${num(amount / 1000)} l` : `${Math.round(amount)} ml`;
  return label && label !== 'ks' ? `${num(amount)}× ${label}` : `${num(amount)} ks`;
}

// Bez fotek (z bezplatných zdrojů byly často nepřesné): emoji jídla na barevném pozadí podle druhu masa.
export const PROTEIN_COLORS = { 'kuře': ['#f6b44b', '#e8762d'], 'hovězí': ['#d9534f', '#8e2c2c'], 'vepřové': ['#f08c7a', '#c4554a'], 'krůtí': ['#e7c06a', '#b8862f'],
  'krevety': ['#ff9f8a', '#e0583f'], 'ryba': ['#6fb7d9', '#2f7ea8'], 'vejce': ['#f3d45c', '#d9a520'], 'vege': ['#8fcf6b', '#4a9a3a'] };
export const thumb = (r, cls = '') => { const [a, b] = PROTEIN_COLORS[r.protein] || PROTEIN_COLORS.vege; return `<div class="thumb ${cls}" style="background:linear-gradient(135deg, ${a}, ${b})"><span class="emoji">${r.emoji}</span></div>`; };

export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), Math.max(2200, msg.length * 55));
}

// ---------- filtrování ----------
export const PREP_BEFORE = /přes noc|den předem|o den dř[ií]v|předchozí den|večer předem/i;
export const PREP_SAME = /nalož|marin/i;
export const QUICK_MIN = 25;
export const shortStep = (t) => { const s = t.split(/(?<=[.!?])\s/)[0]; return s.length > 90 ? s.slice(0, 88) + '…' : s; };
export function prepNote(r) {
  const b = r.steps.find((x) => PREP_BEFORE.test(x));
  if (b) return { before: true, text: shortStep(b) };
  const m = r.steps.find((x) => PREP_SAME.test(x));
  return m ? { before: false, text: shortStep(m) } : null;
}
export const usesFryer = (r) => r.steps.some((x) => /fritéz|air ?fryer/i.test(x));
export const mainCuisine = (c) => String(c || '').split(/[\/,(]/)[0].trim();
export function filtered() {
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
export const rareCount = (r) => r.ingredients.filter((i) => RARE.has(i.catalogId) || RARE_WORDS.test(i.name)).length;
export function tasteProfile() {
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
export const DAY_MS = 864e5;
export const daysAgo = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / DAY_MS : Infinity);
// Losování: bez skrytých a „nechutnalo“, přednostně jídla, která nebyla v plánu poslední 3 týdny.
export function pickRandom(exclude, prevProtein, usedCuisines, extra = () => true) {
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
export function setDay(s, d, id, { double = false } = {}) {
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
export function fillWeek(onlyEmpty = true) {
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
export const isDoubleCook = (st, i) => !!(st.plan[i] && st.leftover[i + 1] && st.plan[i + 1] === st.plan[i]);

// ---------- nákupní seznam ----------
// všechny akce pro surovinu v našich obchodech, nejlevnější první (u každého obchodu jen jeho nejlevnější)
// Skutečná útrata: kolik celých balení musíš koupit (10kg pytel brambor není výhra, když potřebuješ 1 kg).
export function dealCost(d, unit, buy) {
  if (d.packQty) { const packs = Math.max(1, Math.ceil(buy / d.packQty - 0.05)); return { cost: packs * d.packPrice, packs }; }
  return { cost: costOf(unit, buy, d.price), packs: null };
}
export function offersFor(item, unit, buy) {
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
export const portionsText = () => { const ppl = S().settings.people || []; return `pro ${ppl.length} ${ppl.length === 1 ? 'osobu' : ppl.length < 5 ? 'osoby' : 'osob'} (${ppl.map((p) => `${esc(p.name)} ~${lunchKcal(p)} kcal`).join(', ')})`; };
export const pol = (n) => `${n} ${n === 1 ? 'položka' : n < 5 ? 'položky' : 'položek'}`;
export const unitLabel = (unit) => (unit === 'g' ? 'kg' : unit === 'ml' ? 'l' : 'ks');
export const costOf = (unit, buy, unitPrice) => (unitPrice == null ? null : unit === 'ks' ? buy * unitPrice : (buy / 1000) * unitPrice);
export function fmtValid(d) {
  const f = (iso) => { const [, m, day] = iso.split('-'); return `${+day}. ${+m}.`; };
  if (d.validFrom && d.validFrom > todayISO()) return `od ${f(d.validFrom)}${d.validTo ? ` do ${f(d.validTo)}` : ''}`;
  return d.validTo ? `do ${f(d.validTo)}` : '';
}
// Suroviny, které jsou teď v akci v našich obchodech aspoň o 15 % levněji než obvykle (pro „Recepty z akcí“).
export function dealItems() {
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
export function shoppingList() {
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
    const override = st.settings.shops.includes(st.shopOverride[it.key]) ? st.shopOverride[it.key] : null; // obchod mezitím odebraný v Nastavení se ignoruje
    const deal = override ? it.offers.find((o) => o.shop === override) || null : it.offers[0] || null;
    const shop = override || deal?.shop || mainShop;
    const price = deal ? deal.cost : it.regularCost;
    const saving = deal && it.regularCost ? Math.max(0, it.regularCost - price) : 0;
    return { ...it, deal, shop, price, saving, home };
  });
}
export const customAsItems = () => (S().customItems || []).map((c) => ({ key: 'c:' + c.id, customId: c.id, name: c.name, shop: S().settings.shops.includes(c.shop) ? c.shop : 'Kdekoli', category: 'vlastni', custom: true, price: null, saving: 0, offers: [] }));
export function listAsText(items) {
  const order = [...Object.keys(CATEGORIES), 'vlastni'];
  items = [...items].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.name.localeCompare(b.name, 'cs'));
  const byShop = groupBy(items.filter((i) => !S().checked[i.key] && !i.home), (i) => (i.category === 'spiz' ? 'SPÍŽ (zkontroluj doma)' : i.shop));
  return Object.entries(byShop).map(([shop, its]) => `${shop.toUpperCase()}\n` + its.map((i) => i.custom ? `☐ ${i.name}` :
    `☐ ${i.name} – ${fmtAmount(i.buy, i.unit, i.label)}${i.deal ? ` · AKCE ${num(i.deal.price)} Kč/${unitLabel(i.unit)} (${i.deal.title}${i.deal.note ? ', ' + i.deal.note : ''}) ${fmtValid(i.deal)}` : ''}`).join('\n')).join('\n\n');
}
export function groupBy(arr, fn) { return arr.reduce((o, x) => ((o[fn(x)] ||= []).push(x), o), {}); }
