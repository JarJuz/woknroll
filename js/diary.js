// 📒 Deník jídla: co kdo snědl během dne, kalorie a makra vůči cíli z profilu.
// Potraviny: Open Food Facts (hledání + čárové kódy), vlastní/nedávné potraviny, obědy z plánu, odhad přes Gemini, ručně.
// Data: localStorage (offline) + Firestore households/domov/diary/{RRRR-MM}, klíč „idOsoby|datum“.
import { dailyKcal, personFactor, pregWeekNow, trainingBonus } from './nutrition.js';
import { BASIC_FOODS } from './foods-basic.js';
import { NUTRIENTS, SUPP_PRESETS, SUPP_UL, VERDICT, foodWarnings, nutrientTarget, suppTotals, suppText, suppsOf, pregnancyAction, pregnancyChange, pregnancyKeydown, viewPregnancy } from './pregnancy.js';
import { burnedFor, initTraining, viewTraining, viewTrainingModal, trainingAction, trainingChange, trainingInput, trainingModalOpen, closeTrainingModal, trainingBack } from './training.js';

const DAYS_SHORT = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];

export const MEALS = [
  { id: 'snidane', label: 'Snídaně', emoji: '🥐' },
  { id: 'svacina1', label: 'Dopolední svačina', emoji: '🍎' },
  { id: 'obed', label: 'Oběd', emoji: '🍽️' },
  { id: 'svacina2', label: 'Odpolední svačina', emoji: '🥜' },
  { id: 'vecere', label: 'Večeře', emoji: '🌙' },
  { id: 'jine', label: 'Ostatní', emoji: '🍫' },
];

const LS = 'woknroll-diary';
let cache = {};
try { cache = JSON.parse(localStorage.getItem(LS) || '{}'); } catch {}
const saveLocal = () => { try { localStorage.setItem(LS, JSON.stringify(cache)); } catch {} };

let ctx = null;      // pomocné funkce z app.js
let syncApi = null;  // sync.js (po přihlášení)
const watching = {}; // RRRR-MM -> unsubscribe
let syncErr = '';

const dv = { person: null, date: null, add: null, edit: null, suggest: null, day: null, mode: 'food', quick: {} };
const iso = (d) => d.toISOString().slice(0, 10);
const shiftDay = (date, n) => { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };

export function initDiary(c) {
  ctx = c;
  initTraining({ ...c, getRaw: (k) => cache[k], setRaw, keys: (prefix) => Object.keys(cache).filter((k) => k.startsWith(prefix)), lineChart });
}
// Neodeslané záznamy (offline, nepřihlášeno, chyba) – dopošlou se po přihlášení / připojení
const DIRTY = 'woknroll-diary-dirty';
let dirty = new Set();
try { dirty = new Set(JSON.parse(localStorage.getItem(DIRTY) || '[]')); } catch {}
const saveDirty = () => { try { localStorage.setItem(DIRTY, JSON.stringify([...dirty])); } catch {} };
function push(k) {
  dirty.add(k); saveDirty();
  if (!syncApi?.sync?.user) return;
  const v = cache[k];
  syncApi.saveDiary(k.split('|')[1].slice(0, 7), k, v)
    .then(() => { if (cache[k] === v) { dirty.delete(k); saveDirty(); } })
    .catch((e) => { syncErr = e.code === 'permission-denied' ? 'perm' : e.message; ctx.rerenderIf('diary'); });
}
function setRaw(k, v) { cache[k] = v; saveLocal(); push(k); }
export function setDiarySync(m) { syncApi = m; }
// Záloha: celý deník a tréninky; obnovení zapíše záznamy (a pošle je do cloudu)
export const diaryDump = () => JSON.parse(JSON.stringify(cache));
export function diaryRestore(obj) {
  let n = 0;
  for (const [k, v] of Object.entries(obj || {})) if (/^[^|]+\|\d{4}-\d{2}-\d{2}(\|[xw])?$/.test(k)) { setRaw(k, v); n++; }
  ctx.rerenderIf('diary');
  return n;
}
// Pro nákup: co se v deníku (obě osoby) za poslední 3 týdny jí nejčastěji – kupované věci, ne obědy z plánu
export function frequentForShop(limit = 8) {
  const today = ctx.todayISO(); const cnt = new Map();
  for (const [k, list] of Object.entries(cache)) {
    const d = k.split('|')[1];
    if (k.split('|').length !== 2 || !Array.isArray(list) || d > today || d < shiftDay(today, -21)) continue;
    for (const e of list) {
      if (e.src === 'recipe') continue;
      const name = String(e.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim(); // „Skyr (Pilos)“ → „Skyr“
      if (!name) continue;
      const key = nrm(name); const o = cnt.get(key) || { name, n: 0, days: new Set() };
      o.n++; o.days.add(d); cnt.set(key, o);
    }
  }
  return [...cnt.values()].filter((o) => o.days.size >= 3).sort((a, b) => b.days.size - a.days.size).slice(0, limit).map((o) => ({ name: o.name, days: o.days.size }));
}
// Po přihlášení: dopošli neodeslané a začni hlídat všechny měsíce, které jsou v tomto zařízení
// (záznamy, které v cloudu úplně chybí, se při prvním načtení měsíce nahrají – viz ensureWatch).
export function flushDiary() {
  if (!syncApi?.sync?.user) return;
  for (const k of [...dirty]) { if (k in cache) push(k); else dirty.delete(k); }
  saveDirty();
  new Set(Object.keys(cache).map((k) => k.split('|')[1]?.slice(0, 7)).filter(Boolean)).forEach(ensureWatch);
}

function person() {
  const ppl = ctx.S().settings.people || [];
  return ppl.find((p) => p.id === dv.person) || ppl[0];
}
const dayKey = (p, date) => `${p.id}|${date}`;
const entriesOf = (p, date) => cache[dayKey(p, date)] || [];

function ensureWatch(ym) {
  if (!syncApi?.sync?.user || watching[ym]) return;
  watching[ym] = syncApi.watchDiary(ym, (data, err, fromCache) => {
    if (err) { syncErr = err; ctx.rerenderIf('diary'); return; }
    syncErr = '';
    let changed = false;
    for (const [k, v] of Object.entries(data)) {
      if (dirty.has(k)) continue; // naše neodeslaná verze má přednost – hned se pošle
      if (JSON.stringify(cache[k]) !== JSON.stringify(v)) { cache[k] = v; changed = true; }
    }
    // co je jen v tomto zařízení (zapsané dřív bez přihlášení), nahraj do cloudu
    if (!fromCache) for (const k of Object.keys(cache)) if (k.split('|')[1]?.startsWith(ym) && !(k in data) && !dirty.has(k)) push(k);
    if (changed) { saveLocal(); ctx.rerenderIf('diary'); }
  });
}
function setEntries(p, date, list) { setRaw(dayKey(p, date), list); }

const extraOf = (p, date) => cache[`${dayKey(p, date)}|x`] || {};
function setExtra(p, date, obj) { setRaw(`${dayKey(p, date)}|x`, obj); }

// ---------- obrázek → zmenšený JPEG v base64 (rychlejší odeslání do Gemini) ----------
async function toJpegB64(file, max = 1400) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.85).split(',')[1];
}

// ---------- váha ----------
const BMI_GAIN = [ // doporučený přírůstek v těhotenství podle BMI před těhotenstvím (IOM)
  { max: 18.5, total: [12.5, 18], wk: [0.44, 0.58] }, { max: 25, total: [11.5, 16], wk: [0.35, 0.5] },
  { max: 30, total: [7, 11.5], wk: [0.23, 0.33] }, { max: 99, total: [5, 9], wk: [0.17, 0.27] },
];
export function pregGainRange(p, week) {
  const base = +p.prePregWeight || +p.weight || 65;
  const bmi = base / (((+p.height || 165) / 100) ** 2);
  const g = BMI_GAIN.find((x) => bmi < x.max);
  const lo = week <= 13 ? (0.5 * week) / 13 : Math.min(g.total[0], 0.5 + (week - 13) * g.wk[0]);
  const hi = week <= 13 ? (2 * week) / 13 : Math.min(g.total[1], 2 + (week - 13) * g.wk[1]);
  return { lo, hi, base, bmi };
}
const weightsOf = (p) => (ctx.S().weights || {})[p.id] || [];

// Jednoduchý čárový graf jedné řady (bez legendy – nadpis ji pojmenuje). Hover/klepnutí: title u bodů.
function lineChart(points, { unit = '', band = null } = {}) {
  if (points.length < 2) return '<p class="muted small">Graf se ukáže od 2 záznamů.</p>';
  const W = 320, H = 110, P = { l: 34, r: 10, t: 10, b: 20 };
  const xs = points.map((pt) => new Date(pt.d).getTime());
  const vals = points.map((pt) => pt.v).concat(band ? [band.lo, band.hi] : []);
  let min = Math.min(...vals), max = Math.max(...vals); if (max - min < 1) { min -= 0.5; max += 0.5; }
  const pad = (max - min) * 0.15; min -= pad; max += pad;
  const x = (t) => P.l + ((t - xs[0]) / (xs[xs.length - 1] - xs[0] || 1)) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
  const path = points.map((pt, i) => `${i ? 'L' : 'M'}${x(xs[i]).toFixed(1)},${y(pt.v).toFixed(1)}`).join('');
  const fmt = (v) => (Math.round(v * 10) / 10).toLocaleString('cs-CZ');
  const dlab = (t) => new Date(t).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
  const last = points[points.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Graf: ${points.length} záznamů, poslední ${fmt(last.v)} ${unit}">
    ${[min + pad, max - pad].map((v) => `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${P.l - 4}" y="${y(v) + 3}" text-anchor="end">${fmt(v)}</text>`).join('')}
    ${band ? `<path class="band" d="M${P.l},${y(band.hi)}H${W - P.r}V${y(band.lo)}H${P.l}Z"/>` : ''}
    <path class="line" d="${path}"/>
    ${points.map((pt, i) => `<circle class="dot ${i === points.length - 1 ? 'last' : ''}" cx="${x(xs[i])}" cy="${y(pt.v)}" r="${i === points.length - 1 ? 4.5 : 3}"><title>${dlab(xs[i])}: ${fmt(pt.v)} ${unit}</title></circle>`).join('')}
    <text class="ax" x="${P.l}" y="${H - 4}">${dlab(xs[0])}</text><text class="ax" x="${W - P.r}" y="${H - 4}" text-anchor="end">${dlab(xs[xs.length - 1])}</text>
  </svg>`;
}

// ---------- týdenní souhrn ----------
function weekHtml(p, t) {
  const { num } = ctx;
  const days = [...Array(7)].map((_, i) => shiftDay(dv.date, i - 6));
  const rows = days.map((d) => ({ d, tot: sum(entriesOf(p, d)), n: entriesOf(p, d).length }));
  const logged = rows.filter((r) => r.n);
  if (!logged.length) return '';
  const avgK = logged.reduce((a, r) => a + r.tot.kcal, 0) / logged.length;
  const avgP = logged.reduce((a, r) => a + r.tot.p, 0) / logged.length;
  const inTarget = logged.filter((r) => { const tk = targets(p, r.d).kcal; return Math.abs(r.tot.kcal - tk) <= tk * 0.1; }).length;
  const W = 320, H = 120, P = { l: 6, r: 6, t: 12, b: 20 }, bw = (W - P.l - P.r) / 7;
  const max = Math.max(t.kcal * 1.25, ...rows.map((r) => r.tot.kcal));
  const y = (v) => P.t + (1 - v / max) * (H - P.t - P.b);
  const bars = rows.map((r, i) => {
    const x = P.l + i * bw + 4, w = bw - 8, top = y(r.tot.kcal), h = Math.max(0, H - P.b - top);
    const dn = DAYS_SHORT[(new Date(r.d + 'T12:00:00').getDay() + 6) % 7];
    return `<g><path class="bar ${r.tot.kcal > t.kcal * 1.1 ? 'over' : ''}" d="M${x},${H - P.b}V${top + 4}Q${x},${top} ${x + 4},${top}H${x + w - 4}Q${x + w},${top} ${x + w},${top + 4}V${H - P.b}Z" ${h ? '' : 'style="display:none"'}><title>${dn} ${new Date(r.d + 'T12:00:00').toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' })}: ${Math.round(r.tot.kcal)} kcal · ${Math.round(r.tot.p)} g bílkovin</title></path>
      <text class="ax" x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${dn}</text></g>`;
  }).join('');
  return `<section class="diary-card"><h3>📊 Posledních 7 dní</h3>
    <div class="stat-grid"><div><b>${Math.round(avgK)}</b><span>kcal průměrně (cíl ${t.kcal})</span></div><div><b>${Math.round(avgP)} g</b><span>bílkovin průměrně (cíl ${t.p})</span></div><div><b>${inTarget}/${logged.length}</b><span>dní v cíli ±10 %</span></div></div>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kalorie za posledních 7 dní">${bars}
      <line class="target" x1="${P.l}" x2="${W - P.r}" y1="${y(t.kcal)}" y2="${y(t.kcal)}"/><text class="ax" x="${W - P.r}" y="${y(t.kcal) - 3}" text-anchor="end">cíl ${t.kcal}</text></svg>
    <p class="muted small">Klepnutím na sloupec uvidíš hodnoty dne. Počítají se jen dny se zápisem.</p></section>`;
}

// ---------- cíle ----------
export function targets(p, date = dv.date || ctx.todayISO()) {
  const bonus = trainingBonus(p, burnedFor(p, date));
  const kcal = dailyKcal(p) + bonus;
  const preg = pregWeekNow(p) != null;
  const protein = Math.round((+p.weight || 70) * (preg ? 1.2 : p.goal === 'lose' ? 1.8 : 1.4));
  const fat = Math.round((kcal * 0.3) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, p: protein, f: fat, c: carbs, bonus };
}
const sum = (list) => list.reduce((a, e) => ({ kcal: a.kcal + (+e.kcal || 0), p: a.p + (+e.p || 0), c: a.c + (+e.c || 0), f: a.f + (+e.f || 0) }), { kcal: 0, p: 0, c: 0, f: 0 });

// ---------- potraviny ----------
// food = {id, name, brand, per100: {kcal,p,c,f}, unitG (g na kus/porci), unitLabel, barcode, src}
function rememberFood(food) {
  ctx.update((s) => {
    const list = (s.foods || []).filter((f) => f.id !== food.id);
    list.unshift({ ...food, last: Date.now(), uses: ((s.foods || []).find((f) => f.id === food.id)?.uses || 0) + 1 });
    s.foods = list.slice(0, 150);
  }, { silent: true });
}
const offFood = (p) => {
  const n = p.nutriments || {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
  if (kcal == null) return null;
  const q = String(p.serving_size || '').match(/(\d+[.,]?\d*)\s*g/i);
  return {
    id: 'off-' + p.code, barcode: p.code, src: 'off',
    name: p.product_name_cs || p.product_name || 'Produkt', brand: (Array.isArray(p.brands) ? p.brands[0] || '' : String(p.brands || '').split(',')[0]).replace(/^[a-z]{2}:/, '').trim(),
    per100: { kcal: +kcal, p: +(n.proteins_100g || 0), c: +(n.carbohydrates_100g || 0), f: +(n.fat_100g || 0) },
    unitG: q ? +q[1].replace(',', '.') : null, unitLabel: q ? 'porce' : null,
  };
};
const OFF_FIELDS = 'code,product_name,product_name_cs,brands,nutriments,serving_size';
// Hledání: nový rychlý vyhledávač Open Food Facts, při chybě starší API (to má limit 10 dotazů/min).
// Obchody → jejich vlastní značky (na obalech je značka, ne název obchodu)
const STORE_BRANDS = {
  lidl: ['pilos', 'milbona', 'chef select', 'crownfield', 'freeway', 'solevita', 'favorina', 'vitasia', 'kania', 'deluxe', 'alesto', 'snack day', 'combino', 'ocean sea', 'sondey', 'vemondo', 'bellarom', 'fin carré', 'italiamo', 'baresa', 'linessa', 'harvest basket', 'gelatelli'],
  kaufland: ['k-classic', 'k-bio', 'k-purland', 'k-take it veggie', 'k-free', 'k-favourites'],
  tesco: ['tesco', 'tesco finest', 'tesco value', 'tesco everyday'],
  albert: ['albert', 'albert excellent', "nature's promise", 'albert quality', 'albert bio'],
  billa: ['billa', 'clever', 'billa bio', 'billa premium', 'ja! natürlich'],
  penny: ['karlova koruna', 'penny', 'naše', 'penny ready'],
  globus: ['globus', 'váš výběr'],
};
const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Hledání: rychlý vyhledávač Open Food Facts (po stránkách), u obchodů hledá podle jejich značek a dofiltruje slova.
// Vrací { items, more }.
async function searchOff(q, page = 1) {
  const words = nrm(q).split(/\s+/).filter(Boolean);
  const store = words.find((w) => STORE_BRANDS[w]);
  const rest = words.filter((w) => w !== store);
  const sal = async (query, size, pg = page) => {
    const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=${size}&page=${pg}&langs=cs&fields=${OFF_FIELDS}`);
    if (!r.ok) throw new Error('bad');
    const d = await r.json();
    return { items: (d.hits || []).map(offFood).filter(Boolean), more: pg < (d.page_count || 1), pages: d.page_count || 1 };
  };
  // jogurt ~ yoghurt apod. – názvy výrobků bývají v různých jazycích
  const SYN = { jogurt: ['jogurt', 'yog', 'joghurt'], syr: ['syr', 'cheese', 'formaggio', 'gouda', 'eidam', 'mozzarell', 'parmez', 'parmigian'], mleko: ['mleko', 'milk', 'milch'], sunka: ['sunka', 'ham', 'schinken'], cokolada: ['cokolad', 'chocola', 'schoko'], chleb: ['chleb', 'bread', 'brot'] };
  const hit = (f, w) => (SYN[w] || [w]).some((x) => nrm(`${f.name} ${f.brand}`).includes(x));
  try {
    if (store) {
      const bq = STORE_BRANDS[store].map((b) => `brands:"${b}"`).join(' OR ');
      if (!rest.length) return sal(bq, 100);
      // obchod + slovo: projdi víc stránek najednou a dofiltruj (vyhledávač kombinaci neumí)
      const first = await sal(bq, 100, 1);
      const others = await Promise.all([...Array(Math.min(first.pages, 8) - 1)].map((_, k) => sal(bq, 100, k + 2).catch(() => ({ items: [] }))));
      const all = [first, ...others].flatMap((r) => r.items);
      return { items: all.filter((f) => rest.every((w) => hit(f, w))), more: false };
    }
    const res = await sal(q, 40);
    if (res.items.length || page > 1) return res;
  } catch {}
  if (page > 1) return { items: [], more: false };
  const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=40&lc=cs&cc=cz&fields=${OFF_FIELDS}`).catch(() => null);
  if (!r || !r.ok) throw new Error('Databáze potravin teď neodpovídá, zkus to za chvíli (nebo použij ✨ odhad).');
  return { items: ((await r.json()).products || []).map(offFood).filter(Boolean), more: false };
}
const basicMatches = (q) => { const ws = nrm(q).split(/\s+/).filter(Boolean); return ws.length ? BASIC_FOODS.filter((f) => ws.every((w) => nrm(f.name).includes(w))).slice(0, 25) : []; };
async function barcodeOff(code) {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`);
  const d = await r.json();
  return d.status === 1 ? offFood({ ...d.product, code }) : null;
}

// ---------- skener čárových kódů ----------
let scanner = null;
async function startScan() {
  const video = document.getElementById('scan-video');
  if (!video) return;
  const A = dv.add;
  const alive = () => dv.add === A && A?.tab === 'scan'; // okno mezitím zavřené / jiná záložka → kameru hned vypnout
  const done = async (code) => {
    stopScan();
    if (dv.add !== A) return;
    dv.add.busy = true; dv.add.msg = `Kód ${code} – hledám…`; ctx.render();
    try {
      const own = (ctx.S().foods || []).find((f) => f.barcode === code);
      const food = own || await barcodeOff(code);
      if (food) { dv.add.pick = food; dv.add.grams = food.unitG || 100; dv.add.msg = ''; }
      else { dv.add.tab = 'manual'; dv.add.manual = { name: '', barcode: code }; dv.add.msg = `Výrobek s kódem ${code} v databázi není. Vyfoť nutriční tabulku na obalu (nebo ji opiš) – příště už ho appka bude znát.`; }
    } catch (e) { dv.add.msg = e.message; }
    dv.add.busy = false; ctx.render();
  };
  try {
    if ('BarcodeDetector' in window) {
      const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (!alive()) { stream.getTracks().forEach((t) => t.stop()); return; }
      video.srcObject = stream; await video.play();
      let alive = true;
      scanner = { stop: () => { alive = false; stream.getTracks().forEach((t) => t.stop()); } };
      const loop = async () => {
        if (!alive) return;
        try { const r = await det.detect(video); if (r[0]) return done(r[0].rawValue); } catch {}
        requestAnimationFrame(loop);
      };
      loop();
    } else {
      if (!window.ZXingBrowser) await new Promise((ok, err) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/umd/zxing-browser.min.js'; s.onload = ok; s.onerror = () => err(new Error('Skener se nepodařilo načíst (jsi offline?)')); document.head.appendChild(s); });
      const reader = new window.ZXingBrowser.BrowserMultiFormatReader();
      const controls = await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, (res) => { if (res) done(res.getText()); });
      if (!alive()) { controls.stop(); return; }
      scanner = { stop: () => controls.stop() };
    }
  } catch (e) {
    dv.add.msg = e.name === 'NotAllowedError' ? 'Appka nemá přístup ke kameře – povol ho v nastavení prohlížeče.' : `Kamera nejde spustit: ${e.message}`;
    ctx.render();
  }
}
function stopScan() { try { scanner?.stop(); } catch {} scanner = null; }

// ---------- časté potraviny: co se v daném jídle za posledních 6 týdnů zapisovalo aspoň 2× ----------
function frequentByMeal(p) {
  const by = {};
  for (let i = 1; i <= 42; i++) {
    for (const e of entriesOf(p, shiftDay(dv.date, -i))) {
      const m = (by[e.meal] ||= new Map()); const k = nrm(e.name);
      const o = m.get(k); if (o) o.n++; else m.set(k, { n: 1, e }); // první nalezený = nejnovější (aktuální gramáž)
    }
  }
  const today = entriesOf(p, dv.date);
  const out = {};
  for (const [meal, m] of Object.entries(by)) {
    const have = new Set(today.filter((e) => e.meal === meal).map((e) => nrm(e.name)));
    out[meal] = [...m.entries()].filter(([k, o]) => o.n >= 2 && !have.has(k)).sort((a, b) => b[1].n - a[1].n).slice(0, 4).map(([, o]) => o.e);
  }
  return out;
}

// ---------- vitamíny a minerály dne (odhad přes Gemini, uloží se ke dni) ----------
const nutrSig = (list) => list.map((e) => `${e.name}:${Math.round(e.grams || 0)}:${e.portion || ''}`).sort().join('|');
// Živiny dne: jídlo (odhad AI, uložený ke dni) + doplňky (přesně podle nastavení osoby)
function nutrState(p, list) {
  const x = extraOf(p, dv.date);
  const saved = x.nutr;
  const fresh = !!saved && saved.sig === nutrSig(list);
  const supp = suppTotals(p, x.suppSkip || {});
  const rows = NUTRIENTS.map((n) => {
    const t = nutrientTarget(n, p); const food = saved ? +saved.v[n.k] || 0 : 0; const sp = supp[n.k] || 0;
    return { n, t, food, supp: sp, total: food + sp, pct: Math.round(((food + sp) / t) * 100) };
  });
  return { x, saved, fresh, supp, rows };
}
const fmtN = (v) => (v >= 10 ? String(Math.round(v)) : (Math.round(v * 10) / 10).toLocaleString('cs-CZ'));
function suppHtml(p) {
  const { esc } = ctx;
  const x = extraOf(p, dv.date); const skip = x.suppSkip || {};
  const list = suppsOf(p);
  const f = dv.suppForm;
  return `<div class="supps">
    <h4>💊 Doplňky stravy <span class="muted small">· počítají se každý den, když je neodškrtneš</span></h4>
    ${list.map((sp) => `<div class="supp-row"><label class="toggle"><input type="checkbox" data-action="d-supp-take" data-id="${esc(sp.id)}" ${skip[sp.id] ? '' : 'checked'}>
      <span><b>${esc(sp.name)}</b>${+sp.qty > 1 ? ` ${sp.qty}×` : ''} <span class="muted small">${esc(suppText(sp))}</span></span></label>
      <button class="icon small" data-action="d-supp-del" data-id="${esc(sp.id)}" title="Odebrat doplněk">✕</button></div>`).join('') || '<p class="muted small">Zatím žádné. Přidej, co bereš – živiny z nich se přičtou k jídlu.</p>'}
    ${f ? `<div class="supp-form">
      <label class="fld">Předvolba<select id="d-supp-preset"><option value="">– vlastní –</option>${SUPP_PRESETS.map((pr, i) => `<option value="${i}" ${f.preset === String(i) ? 'selected' : ''}>${esc(pr.name)}</option>`).join('')}</select></label>
      <label class="fld">Název<input id="d-supp-name" value="${esc(f.name || '')}"></label>
      <p class="muted small">Obsah v 1 tabletě/kapsli${f.note ? ` (${esc(f.note)})` : ''} – zkontroluj podle obalu:</p>
      <div class="pc-grid">${NUTRIENTS.filter((n) => n.k !== 'vlaknina').map((n) => `<label class="fld">${n.label} (${n.unit})<input id="d-supp-${n.k}" type="number" inputmode="decimal" value="${esc(f.n?.[n.k] ?? '')}"></label>`).join('')}
        <label class="fld">Kusů denně<input id="d-supp-qty" type="number" inputmode="numeric" value="${esc(f.qty ?? 1)}"></label></div>
      <div class="row"><button class="btn primary" data-action="d-supp-save">Přidat</button><button class="btn ghost" data-action="d-supp-cancel">Zrušit</button></div></div>`
    : `<div class="row">${list.length ? '' : SUPP_PRESETS.slice(0, 3).map((pr, i) => `<button class="chip small" data-action="d-supp-quick" data-i="${i}">+ ${esc(pr.name)}</button>`).join('')}<button class="chip small" data-action="d-supp-new">+ Jiný doplněk</button></div>`}
  </div>`;
}
// Týdenní průměr: dny se zápisem jídla za posledních 7 dní, které mají spočítané živiny
function weekNutr(p) {
  const days = [...Array(7)].map((_, i) => shiftDay(dv.date, -i)).filter((d) => entriesOf(p, d).length);
  const done = days.filter((d) => { const x = extraOf(p, d); return x.nutr && x.nutr.sig === nutrSig(entriesOf(p, d)); });
  const todo = days.filter((d) => !done.includes(d) && d !== dv.date);
  const rows = NUTRIENTS.map((n) => {
    const t = nutrientTarget(n, p);
    const avg = done.length ? done.reduce((a, d) => { const x = extraOf(p, d); return a + (+x.nutr.v[n.k] || 0) + (suppTotals(p, x.suppSkip || {})[n.k] || 0); }, 0) / done.length : 0;
    return { n, t, avg, pct: Math.round((avg / t) * 100) };
  });
  return { days, done, todo, rows };
}
function weekNutrHtml(p) {
  const wk = weekNutr(p);
  if (wk.days.length < 2) return '';
  return `<div class="week-nutr"><h4>📅 Průměr za 7 dní <span class="muted small">· ${wk.done.length} ${wk.done.length === 1 ? 'den' : wk.done.length < 5 ? 'dny' : 'dní'} spočítáno</span></h4>
    ${wk.done.length >= 2 ? `<div class="wn-grid">${wk.rows.map((r) => `<div class="${r.pct < 50 ? 'low' : r.pct < 80 ? 'mid' : 'ok'}"><span>${r.n.label}</span><b>${r.pct} %</b></div>`).join('')}</div>
      <p class="muted small">Jeden den nevadí – důležitý je průměr. Červené = pod 50 % cíle, oranžové = pod 80 %.</p>` : '<p class="muted small">Průměr se ukáže od 2 spočítaných dnů.</p>'}
    ${wk.todo.length ? `<button class="btn small ghost" data-action="d-nutr-week" ${dv.nutrBusy ? 'disabled' : ''}>${dv.nutrBusy ? '<span class="spin dark"></span> Počítám…' : `🔬 Spočítat i předchozí dny (${wk.todo.length})`}</button>` : ''}
  </div>`;
}
function nutrHtml(p, list) {
  const { esc } = ctx;
  const { saved, fresh, supp, rows } = nutrState(p, list);
  const preg = pregWeekNow(p) != null;
  const g = dv.nutrBusy;
  const hasSupp = Object.keys(supp).length > 0;
  const over = Object.entries(SUPP_UL).filter(([k, ul]) => (supp[k] || 0) > ul).map(([k, ul]) => `${NUTRIENTS.find((n) => n.k === k).label}: z doplňků ${fmtN(supp[k])} (bezpečný limit ${ul})`);
  const bars = (saved || hasSupp) ? rows.map((r) => {
    const fw = Math.min(100, (r.food / r.t) * 100); const sw = Math.min(100 - fw, (r.supp / r.t) * 100);
    return `<div class="mbar nutr"><div class="mbar-top"><span>${r.n.label}</span><span><b>${fmtN(r.total)}</b> / ${r.t} ${r.n.unit} <span class="muted">(${r.pct} %)</span></span></div>
      <div class="mbar-track split"><div class="mbar-fill ${!saved ? '' : r.pct < 50 ? 'low' : r.pct < 80 ? 'mid' : ''}" style="width:${fw}%"></div><div class="mbar-supp" style="width:${sw}%"></div></div>
      ${r.supp ? `<p class="muted small">${saved ? `jídlo ${fmtN(r.food)} + ` : ''}💊 doplňky ${fmtN(r.supp)} ${r.n.unit}</p>` : ''}
      ${saved && r.pct < 50 ? `<p class="muted small">Dobré zdroje: ${esc(r.n.src)}</p>` : ''}</div>`;
  }).join('') : '';
  return `<section class="diary-card">
    <h3>🔬 Vitamíny a minerály dne</h3>
    ${bars}
    ${!saved && hasSupp ? '<p class="muted small">Zatím jen doplňky – jídlo dne spočítá tlačítko níže.</p>' : ''}
    ${over.length ? `<p class="err">⚠️ ${esc(over.join(' · '))} – poraď se s lékařem nebo lékárníkem.</p>` : ''}
    ${saved?.v.tips?.length && fresh ? `<ul class="pg-tips">${saved.v.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${saved && !fresh ? '<p class="muted small">Jídlo dne se od výpočtu změnilo.</p>' : ''}
    ${list.length ? `<button class="btn small ${saved ? 'ghost' : 'primary'}" data-action="d-nutr" ${g ? 'disabled' : ''}>${g ? '<span class="spin dark"></span> Počítám…' : saved ? '🔄 Přepočítat jídlo' : '🔬 Spočítat z dnešního jídla'}</button>` : '<p class="muted small">Až zapíšeš jídlo, spočítám z něj kyselinu listovou, jód, železo, vápník, omega-3, vitamin D a vlákninu.</p>'}
    ${dv.nutrErr ? `<p class="err">${esc(dv.nutrErr)}</p>` : ''}
    ${weekNutrHtml(p)}
    ${suppHtml(p)}
    <p class="muted small">Jídlo = odhad AI, doplňky podle zadaného složení. Cíle: ${preg ? 'doporučení pro těhotné' : 'běžná denní doporučení'}. „💡 Co ještě sníst?“ navrhuje hlavně to, co chybí.</p>
  </section>`;
}

// ---------- pohledy ----------
const bar = (val, max, label, unit = 'g') => {
  const pct = max ? Math.min(100, (val / max) * 100) : 0;
  return `<div class="mbar"><div class="mbar-top"><span>${label}</span><span><b>${Math.round(val)}</b> / ${Math.round(max)} ${unit}</span></div><div class="mbar-track"><div class="mbar-fill ${val > max * 1.05 ? 'over' : ''}" style="width:${pct}%"></div></div></div>`;
};

function checklistHtml(p) {
  const x = extraOf(p, dv.date);
  const preg = pregWeekNow(p) != null;
  const goal = preg ? 10 : 8;
  const w = +x.water || 0;
  return `<section class="diary-card">
    <h3>✅ Dnes</h3>
    <div class="water"><span>💧 Voda <b>${w}</b>/${goal} sklenic <span class="muted">(${(w * 0.25).toLocaleString('cs-CZ')} l)</span></span>
      <span><button class="icon small" data-action="d-water" data-v="-1" ${w ? '' : 'disabled'}>−</button> <button class="icon small" data-action="d-water" data-v="1">+</button></span></div>
    <div class="glasses">${[...Array(goal)].map((_, i) => `<span class="${i < w ? 'full' : ''}">💧</span>`).join('')}</div>
    ${preg && !suppsOf(p).length ? `<label class="toggle"><input type="checkbox" data-action="d-vit" ${x.vit ? 'checked' : ''}> 💊 Prenatální vitamíny <span class="muted small">(nebo je přidej níže v 🔬 jako doplněk)</span></label>` : ''}
  </section>`;
}
function weightHtml(p) {
  const { esc, num } = ctx;
  const list = weightsOf(p);
  const todayW = list.find((w) => w.d === dv.date);
  const wk = pregWeekNow(p);
  const pts = list.slice(-90).map((w) => ({ d: w.d, v: w.kg }));
  let pregInfo = '', band = null;
  if (wk != null) {
    const r = pregGainRange(p, wk);
    const cur = (list[list.length - 1]?.kg || +p.weight) - r.base;
    band = { lo: r.base + r.lo, hi: r.base + r.hi };
    pregInfo = `<p class="small">🤰 ${wk}. týden: doporučený přírůstek zatím <b>${num(r.lo)}–${num(r.hi)} kg</b> (BMI před těhotenstvím ${num(r.bmi)}). Teď ${cur >= 0 ? '+' : ''}${num(cur)} kg. <span class="muted">Orientačně podle doporučení IOM, rozhoduje lékař.</span></p>`;
  }
  const first = list[0], last = list[list.length - 1];
  return `<section class="diary-card">
    <h3>⚖️ Váha – ${esc(p.name)}</h3>
    <div class="inline"><input id="d-weight" type="number" inputmode="decimal" step="0.1" placeholder="dnešní váha (kg)" value="${todayW ? todayW.kg : ''}"><button class="btn primary" data-action="d-weight-save">Uložit</button></div>
    ${first && last && first !== last ? `<p class="small">Od ${new Date(first.d).toLocaleDateString('cs-CZ')}: <b>${last.kg - first.kg > 0 ? '+' : ''}${num(last.kg - first.kg)} kg</b> (${num(first.kg)} → ${num(last.kg)} kg)</p>` : ''}
    ${pregInfo}
    ${lineChart(pts, { unit: 'kg', band })}
    ${band ? '<p class="muted small">Světlý pruh = doporučené rozmezí váhy pro aktuální týden.</p>' : '<p class="muted small">Uložená váha se propíše do profilu, takže se podle ní přepočítá denní cíl kalorií.</p>'}
  </section>`;
}

export function viewDiary() {
  const { S, esc, num } = ctx;
  const st = S();
  const ppl = st.settings.people || [];
  const p = person();
  if (!p) return '<p class="empty">Nejdřív si v Nastavení přidej osoby.</p>';
  dv.person = p.id;
  if (!dv.date || (dv.today && dv.date === dv.today && dv.today !== ctx.todayISO())) dv.date = ctx.todayISO(); // appka otevřená přes půlnoc
  dv.today = ctx.todayISO();
  const preg = pregWeekNow(p) != null;
  if (dv.mode === 'preg' && !preg) dv.mode = 'food';
  dv.quick = frequentByMeal(p);
  for (const d of [dv.date, shiftDay(dv.date, -21), shiftDay(dv.date, -42)]) ensureWatch(d.slice(0, 7)); // i minulý měsíc (Jako včera, časté potraviny, Minule)
  const list = entriesOf(p, dv.date);
  const tot = sum(list);
  const t = targets(p);
  const left = t.kcal - tot.kcal;
  const today = ctx.todayISO();
  const dateLabel = dv.date === today ? 'Dnes' : dv.date === shiftDay(today, -1) ? 'Včera' : new Date(dv.date + 'T12:00:00').toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'numeric' });
  const dayIdx = (new Date(dv.date + 'T12:00:00').getDay() + 6) % 7;
  const ti = (new Date(today + 'T12:00:00').getDay() + 6) % 7; // plán platí pro tento týden (Po–Ne)
  const planned = st.plan[dayIdx] && dv.date >= shiftDay(today, -ti) && dv.date <= shiftDay(today, 6 - ti) ? ctx.getRecipe(st.plan[dayIdx]) : null;
  const ring = Math.min(1, tot.kcal / (t.kcal || 1));
  return `
  <div class="diary-people">${ppl.map((x) => `<button class="chip ${x.id === p.id ? 'on' : ''}" data-action="d-person" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>
  <div class="seg ${preg ? 'three' : ''}">${[['food', '🍽️ Jídlo'], ['train', '🏋️ Trénink'], ...(preg ? [['preg', '🤰 Těhotenství']] : [])].map(([k, l]) => `<button class="${dv.mode === k ? 'on' : ''}" data-action="d-mode" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="diary-date">
    <button class="icon" data-action="d-day" data-v="-1">◀</button>
    <b>${esc(dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1))}</b>
    <button class="icon" data-action="d-day" data-v="1" ${dv.date >= today ? 'disabled' : ''}>▶</button>
  </div>
  ${syncErr === 'perm' ? '<p class="err">Deník se neukládá do cloudu – ve Firebase je potřeba aktualizovat pravidla (Nastavení appky to popisuje v nápovědě). Zatím se ukládá jen v tomto zařízení.</p>' : ''}
  ${dv.mode === 'train' ? viewTraining(p, dv.date) : dv.mode === 'preg' ? viewPregnancy(p, ctx) : `
  <section class="diary-sum">
    <div class="ring" style="--p:${ring}"><div><b>${Math.round(Math.abs(left))}</b><span>${left >= 0 ? 'kcal zbývá' : 'kcal navíc'}</span></div></div>
    <div class="diary-bars">
      ${bar(tot.kcal, t.kcal, 'Energie', 'kcal')}
      ${bar(tot.p, t.p, 'Bílkoviny')}
      ${bar(tot.c, t.c, 'Sacharidy')}
      ${bar(tot.f, t.f, 'Tuky')}
    </div>
  </section>
  ${t.bonus ? `<p class="muted small train-bonus">🏋️ Cíl dne je navýšený o <b>+${t.bonus} kcal</b> z tréninku${p.goal === 'lose' ? ' (při hubnutí se počítá 80 % spálených)' : ''}.</p>` : ''}
  ${p.nausea ? '<p class="muted small train-bonus">🤢 Režim nevolností: návrhy jídel budou šetrnější. Tipy najdeš v záložce 🤰.</p>' : ''}
  <div class="row two-btn"><button class="btn" data-action="d-day-open">📝 Celý den naráz</button><button class="btn" data-action="d-suggest">💡 Co ještě sníst?</button></div>
  ${MEALS.map((m) => {
    const items = list.filter((e) => e.meal === m.id);
    const s = sum(items);
    return `<section class="meal">
      <div class="meal-head"><h3>${m.emoji} ${m.label}</h3><span class="muted">${items.length ? `${Math.round(s.kcal)} kcal` : ''}</span>
        ${items.length ? `<button class="icon small" title="Uložit jako moje jídlo" data-action="d-combo-save" data-meal="${m.id}">⭐</button>` : ''}
        ${!items.length && entriesOf(p, shiftDay(dv.date, -1)).some((e) => e.meal === m.id) ? `<button class="btn small ghost" data-action="d-copy" data-meal="${m.id}" title="Zkopírovat ze včerejška">📋 Jako včera</button>` : ''}
        <button class="btn small" data-action="d-add" data-meal="${m.id}">+ Přidat</button></div>
      ${m.id === 'obed' && planned && !items.some((e) => e.ref === planned.id) ? `<button class="plan-lunch" data-action="d-plan" data-id="${planned.id}">🍽️ Přidat oběd z plánu: <b>${esc(planned.name)}</b> (${num(personFactor(p, planned))}× porce ≈ ${Math.round(planned.kcal * personFactor(p, planned))} kcal)</button>` : ''}
      ${(dv.quick[m.id] || []).length ? `<div class="quick-row">${dv.quick[m.id].map((q, i) => `<button class="chip small" data-action="d-quick" data-meal="${m.id}" data-i="${i}" title="Přidat stejné množství jako minule">+ ${esc(q.name)} <span class="muted">${Math.round(q.kcal)}</span></button>`).join('')}</div>` : ''}
      ${items.length ? `<ul class="entries">${items.map((e) => { const wn = preg ? foodWarnings(e.name) : []; return `<li data-action="d-edit" data-id="${esc(e.id)}">
        <span class="en-name">${esc(e.name)}${e.grams ? ` <span class="muted">${Math.round(e.grams)} g</span>` : e.portion ? ` <span class="muted">${num(e.portion)}× porce</span>` : ''}</span>
        <span class="en-kcal">${Math.round(e.kcal)} kcal</span>
        <span class="en-macro muted">B ${Math.round(e.p)} · S ${Math.round(e.c)} · T ${Math.round(e.f)}</span>
        ${wn.length ? `<span class="en-warn ${wn[0].v}">${VERDICT[wn[0].v].icon} ${esc(wn.map((w) => w.name).join(', '))} – klepni pro detail</span>` : ''}
      </li>`; }).join('')}</ul>` : ''}
    </section>`;
  }).join('')}
  ${checklistHtml(p)}
  ${nutrHtml(p, list)}
  ${weightHtml(p)}
  ${weekHtml(p, t)}
  <p class="muted small">Cíl: ${t.kcal} kcal, ${t.p} g bílkovin, ${t.c} g sacharidů, ${t.f} g tuků denně (z profilu v Nastavení). Hodnoty potravin z Open Food Facts nebo odhad – berte je orientačně.</p>`}`;
}

export function viewDiaryModal() {
  const { esc, num, S } = ctx;
  if (trainingModalOpen()) return viewTrainingModal(person());
  if (dv.suggest) {
    const g = dv.suggest; const meal = MEALS.find((m) => m.id === g.meal);
    return `<div class="overlay" data-action="d-close-bg"><div class="modal sheet" role="dialog"><div class="grabber"></div>
      <button class="close" data-action="d-close">✕</button>
      <div class="modal-body"><h2>💡 Co sníst – ${meal.label.toLowerCase()}</h2>
        <p class="muted small">${g.remaining ? `Zbývá ${Math.round(g.remaining.kcal)} kcal a ${Math.round(g.remaining.p)} g bílkovin.` : ''}
          <select id="d-sug-meal" class="fsel">${MEALS.map((m) => `<option value="${m.id}" ${m.id === g.meal ? 'selected' : ''}>${m.label}</option>`).join('')}</select></p>
        ${g.busy ? '<p class="muted"><span class="spin dark"></span> Vymýšlím…</p>' : ''}
        ${g.err ? `<p class="err">${esc(g.err)}</p>` : ''}
        ${(g.options || []).map((o, i) => { const t = o.items.reduce((a, x) => ({ k: a.k + x.kcal, p: a.p + x.p }), { k: 0, p: 0 }); return `<div class="sug">
          <b>${esc(o.title)}</b> <span class="muted">${Math.round(t.k)} kcal · ${Math.round(t.p)} g B</span>
          <p class="small">${esc(o.desc)}</p>
          ${o.boost ? `<p class="small boost">🔬 Doplní: ${esc(o.boost)}</p>` : ''}
          <p class="muted small">${o.items.map((x) => `${esc(x.name)} ${Math.round(x.grams)} g`).join(' · ')}</p>
          <button class="btn small primary" data-action="d-sug-add" data-i="${i}">+ Přidat do: ${meal.label}</button></div>`; }).join('')}
        ${g.options && !g.busy ? '<button class="btn ghost small" data-action="d-suggest-go">🔄 Jiné návrhy</button>' : ''}
      </div></div></div>`;
  }
  if (dv.day) {
    const d = dv.day; const dict = ctx.isDictating('d-day-text');
    const tot = (d.items || []).reduce((a, x) => a + x.kcal, 0);
    return `<div class="overlay" data-action="d-close-bg"><div class="modal sheet" role="dialog"><div class="grabber"></div>
      <button class="close" data-action="d-close">✕</button>
      <div class="modal-body"><h2>📝 Celý den naráz <span class="muted small">· ${esc(person().name)}</span></h2>
        <label class="fld">Napiš nebo nadiktuj, co jsi dnes jedl/a<textarea id="d-day-text" rows="4" placeholder="např. ráno 2 rohlíky se šunkou a kafe s mlékem, svačina jogurt a jablko, oběd z plánu, večer 3 vajíčka a chleba">${esc(d.text || '')}</textarea></label>
        <div class="row">
          <button class="btn ${dict ? 'rec' : ''}" data-action="dictate" data-target="d-day-text">${dict ? '⏹ Zastavit' : '🎤 Diktovat'}</button>
          <button class="btn primary" data-action="d-day-go" ${d.busy || dict ? 'disabled' : ''}>${d.busy ? '<span class="spin"></span> Rozděluji…' : '✨ Rozdělit do jídel'}</button>
        </div>
        ${dict ? '<p class="muted small">🔴 Poslouchám… pak klepni na Zastavit a Rozdělit.</p>' : ''}
        ${d.err ? `<p class="err">${esc(d.err)}</p>` : ''}
        ${d.items ? (d.items.length ? MEALS.filter((m) => d.items.some((x) => x.meal === m.id)).map((m) => `<h4>${m.emoji} ${m.label}</h4><ul class="entries pick">${d.items.map((x, i) => (x.meal === m.id ? `<li><span class="en-name">${esc(x.name)}${x.grams ? ` <span class="muted">${Math.round(x.grams)} g</span>` : ''}</span><span class="en-kcal">${Math.round(x.kcal)} kcal <button class="icon small" data-action="d-day-rm" data-i="${i}" title="Odebrat">✕</button></span><span class="en-macro muted">B ${Math.round(x.p)} · S ${Math.round(x.c)} · T ${Math.round(x.f)}</span></li>` : '')).join('')}</ul>`).join('')
        + `<button class="btn primary big" data-action="d-day-save">Přidat vše (${d.items.length} položek, ${Math.round(tot)} kcal)</button>` : '<p class="muted">Nic jsem nerozpoznal – zkus to napsat jinak.</p>') : ''}
      </div></div></div>`;
  }
  if (dv.edit) {
    const p = person();
    const e = entriesOf(p, dv.date).find((x) => x.id === dv.edit);
    if (!e) { dv.edit = null; return ''; }
    return `<div class="overlay" data-action="d-close-bg"><div class="modal sheet" role="dialog"><div class="grabber"></div>
      <button class="close" data-action="d-close">✕</button>
      <div class="modal-body"><h2>${esc(e.name)}</h2>
        ${e.per100 ? `<label class="fld">Množství (g)<input id="d-edit-g" type="number" inputmode="decimal" value="${Math.round(e.grams)}"></label>` : e.portion ? `<label class="fld">Porce (×)<input id="d-edit-portion" type="number" inputmode="decimal" step="0.1" value="${e.portion}"></label>` : ''}
        <label class="fld">Jídlo<select id="d-edit-meal">${MEALS.map((m) => `<option value="${m.id}" ${m.id === e.meal ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
        <p>${Math.round(e.kcal)} kcal · B ${Math.round(e.p)} g · S ${Math.round(e.c)} g · T ${Math.round(e.f)} g</p>
        ${pregWeekNow(p) != null ? foodWarnings(e.name).map((w) => `<div class="pg-res ${w.v}"><b>${VERDICT[w.v].icon} ${esc(w.name)}</b><p class="small">${esc(w.why)}</p></div>`).join('') : ''}
        <div class="row"><button class="btn primary" data-action="d-edit-save">Uložit</button><button class="btn ghost" data-action="d-del">🗑 Smazat</button></div>
      </div></div></div>`;
  }
  const a = dv.add;
  if (!a) return '';
  const meal = MEALS.find((m) => m.id === a.meal);
  const foods = S().foods || [];
  let body = '';
  if (a.pick) {
    const f = a.pick;
    const g = +a.grams || 0;
    const k = g / 100;
    body = `<h3>${esc(f.name)}${f.brand ? ` <span class="muted">· ${esc(f.brand)}</span>` : ''}</h3>
      <p class="muted small">Na 100 g: ${Math.round(f.per100.kcal)} kcal · B ${num(f.per100.p)} · S ${num(f.per100.c)} · T ${num(f.per100.f)}</p>
      <label class="fld">Množství (g)<input id="d-grams" type="number" inputmode="decimal" value="${g}"></label>
      <div class="row quick-g">${[...(f.unitG ? [[f.unitG, `1 ${f.unitLabel || 'kus'} (${Math.round(f.unitG)} g)`]] : []), [50, '50 g'], [100, '100 g'], [150, '150 g'], [200, '200 g']].map(([v, l]) => `<button class="chip small" data-action="d-g" data-v="${v}">${l}</button>`).join('')}</div>
      <p class="d-result"><b>${Math.round(f.per100.kcal * k)} kcal</b> · B ${Math.round(f.per100.p * k)} g · S ${Math.round(f.per100.c * k)} g · T ${Math.round(f.per100.f * k)} g</p>
      <div class="row"><button class="btn primary big" data-action="d-save">Přidat do: ${meal.label}</button><button class="btn ghost" data-action="d-back">Zpět</button></div>`;
  } else if (a.tab === 'scan') {
    body = `<div class="scan-box"><video id="scan-video" playsinline muted></video><div class="scan-line"></div></div>
      <p class="muted small">Namiř kameru na čárový kód výrobku.</p>`;
  } else if (a.tab === 'ai') {
    const dict = ctx.isDictating('d-ai-text');
    body = `<label class="fld">Co jsi snědl/a? (napiš, nadiktuj, nebo vyfoť talíř)<textarea id="d-ai-text" rows="3" placeholder="např. 2 rohlíky s máslem a šunkou, bílý jogurt a banán">${esc(a.aiText || '')}</textarea></label>
      <div class="row">
        <button class="btn ${dict ? 'rec' : ''}" data-action="dictate" data-target="d-ai-text">${dict ? '⏹ Zastavit' : '🎤 Diktovat'}</button>
        <label class="btn ${a.busy ? 'disabled' : ''}">📸 Vyfotit talíř<input type="file" id="d-plate" accept="image/*" capture="environment" hidden></label>
        <button class="btn primary" data-action="d-ai" ${a.busy || dict ? 'disabled' : ''}>${a.busy ? '<span class="spin"></span> Počítám…' : '✨ Odhadnout'}</button>
      </div>
      <div class="row quick-src">${[["🍔 McDonald's", "McDonald's: "], ['🍗 KFC', 'KFC: '], ['🍽️ Restaurace', 'V restauraci: '], ['🥡 Jídelna', 'Oběd v jídelně: ']].map(([l, v]) => `<button class="chip small" data-action="d-ai-prefix" data-v="${esc(v)}">${l}</button>`).join('')}</div>
      ${dict ? '<p class="muted small">🔴 Poslouchám… pak klepni na Zastavit a Odhadnout.</p>' : ''}
      ${a.photo ? '<p class="muted small">📸 Odhad z fotky – zkontroluj položky. Text v poli se použije jako upřesnění.</p>' : ''}
      ${a.aiResult ? `<ul class="entries pick">${a.aiResult.map((x, i) => `<li><span class="en-name">${esc(x.name)} <span class="muted">${Math.round(x.grams)} g</span></span><span class="en-kcal">${Math.round(x.kcal)} kcal</span><span class="en-macro muted">B ${Math.round(x.p)} · S ${Math.round(x.c)} · T ${Math.round(x.f)}</span></li>`).join('')}</ul>
        <button class="btn primary big" data-action="d-ai-save">Přidat vše do: ${meal.label}</button>` : ''}`;
  } else if (a.tab === 'manual') {
    const m = a.manual || {};
    body = `${m.barcode ? `<p class="muted small">Čárový kód ${esc(m.barcode)} – po uložení ho appka bude znát.</p>` : ''}
      <label class="btn photo-btn ${a.busy ? 'disabled' : ''}">${a.busy ? '<span class="spin dark"></span> Čtu tabulku…' : '📸 Vyfotit nutriční tabulku na obalu'}
        <input type="file" id="d-photo" accept="image/*" capture="environment" hidden ${a.busy ? 'disabled' : ''}></label>
      <p class="muted small">Gemini z fotky přečte název a hodnoty na 100 g. Zkontroluj je a případně oprav.</p>
      <label class="fld">Název<input id="d-m-name" value="${esc(m.name || '')}"></label>
      <p class="muted small">Hodnoty na 100 g (z obalu):</p>
      <div class="pc-grid">${[['kcal', 'kcal'], ['p', 'Bílkoviny'], ['c', 'Sacharidy'], ['f', 'Tuky']].map(([k, l]) => `<label class="fld">${l}<input id="d-m-${k}" type="number" inputmode="decimal" value="${esc(m[k] ?? '')}"></label>`).join('')}</div>
      <label class="fld">Gramů v 1 kusu/porci (nepovinné)<input id="d-m-unit" type="number" inputmode="decimal" value="${esc(m.unitG ?? '')}"></label>
      <button class="btn primary" data-action="d-manual">Pokračovat</button>`;
  } else {
    const q = (a.q || '').toLowerCase();
    const mine = foods.filter((f) => !q || `${f.name} ${f.brand || ''}`.toLowerCase().includes(q)).slice(0, q ? 20 : 12);
    const combos = (S().combos || []).filter((c) => !q || c.name.toLowerCase().includes(q));
    body = `<div class="inline"><input id="d-q" type="search" placeholder="Hledat potravinu (tvaroh, kuřecí prsa…)" value="${esc(a.q || '')}"><button class="btn" data-action="d-search">🔍</button></div>
      ${combos.length ? `<h4>⭐ Moje jídla</h4><ul class="entries pick">${combos.map((c) => `<li data-action="d-combo-add" data-id="${esc(c.id)}"><span class="en-name">${esc(c.name)} <span class="muted">${c.items.length} položek</span></span><span class="en-kcal">${Math.round(c.items.reduce((x, i) => x + i.kcal, 0))} kcal<button class="icon small combo-del" data-action="d-combo-del" data-id="${esc(c.id)}" title="Smazat">✕</button></span></li>`).join('')}</ul>` : ''}
      ${mine.length ? `<h4>${q ? 'Tvoje potraviny' : 'Nedávné'}</h4><ul class="entries pick">${mine.map((f) => `<li data-action="d-pick" data-src="mine" data-id="${esc(f.id)}"><span class="en-name">${esc(f.name)}${f.brand ? ` <span class="muted">${esc(f.brand)}</span>` : ''}</span><span class="en-kcal">${Math.round(f.per100.kcal)} kcal/100 g</span></li>`).join('')}</ul>` : ''}
      ${basicMatches(a.q).length ? `<h4>Základní potraviny</h4><ul class="entries pick">${basicMatches(a.q).map((f) => `<li data-action="d-pick" data-src="basic" data-id="${f.id}"><span class="en-name">${esc(f.name)}${f.unitG ? ` <span class="muted">1 ${esc(f.unitLabel)} ≈ ${f.unitG} g</span>` : ''}</span><span class="en-kcal">${Math.round(f.per100.kcal)} kcal/100 g</span></li>`).join('')}</ul>` : ''}
      ${!a.q ? '<p class="muted small">Tip: napiš surovinu (rohlík, kuřecí prsa), výrobek nebo obchod (lidl, kaufland, tesco… + slovo, třeba „lidl skyr“). Pak 🔍 prohledá i databázi výrobků.</p>' : ''}
      ${a.busy ? '<p class="muted"><span class="spin dark"></span> Hledám v databázi…</p>' : ''}
      ${a.results ? (a.results.length ? `<h4>Výrobky (Open Food Facts) · ${a.results.length}</h4><ul class="entries pick">${a.results.map((f, i) => `<li data-action="d-pick" data-src="res" data-i="${i}"><span class="en-name">${esc(f.name)}${f.brand ? ` <span class="muted">${esc(f.brand)}</span>` : ''}</span><span class="en-kcal">${Math.round(f.per100.kcal)} kcal/100 g</span></li>`).join('')}</ul>${a.more ? `<button class="btn small wide" data-action="d-more" ${a.busy ? 'disabled' : ''}>Načíst další výrobky</button>` : ''}` : '<p class="muted">Nic nenalezeno – zkus jiný název, čárový kód, 📸 vyfocení tabulky nebo ✨ odhad.</p>') : ''}`;
  }
  return `<div class="overlay" data-action="d-close-bg"><div class="modal sheet" role="dialog"><div class="grabber"></div>
    <button class="close" data-action="d-close">✕</button>
    <div class="modal-body">
      <h2>${meal.emoji} ${meal.label} <span class="muted small">· ${esc(person().name)}</span></h2>
      ${a.pick ? '' : `<div class="d-tabs">${[['search', '🔍 Hledat'], ['scan', '📷 Kód'], ['ai', '✨ Odhad'], ['manual', '✏️ Ručně']].map(([k, l]) => `<button class="chip ${a.tab === k ? 'on' : ''}" data-action="d-tab" data-v="${k}">${l}</button>`).join('')}</div>`}
      ${a.msg ? `<p class="muted small">${esc(a.msg)}</p>` : ''}
      ${body}
    </div></div></div>`;
}

// Odhad živin jednoho dne přes AI a uložení ke dni (datum zachycené předem – uživatel mezitím může přepnout den)
async function analyzeDay(p, date) {
  const list = entriesOf(p, date); if (!list.length) return;
  const sp = suppTotals(p, extraOf(p, date).suppSkip || {});
  const v = await ctx.nutrients({ items: list.map((e) => ({ name: e.portion ? `${e.name} (${e.portion}× porce, ${Math.round(e.kcal)} kcal)` : e.name, grams: e.grams || 0 })), keys: NUTRIENTS.map((n) => n.k),
    targets: NUTRIENTS.map((n) => `${n.label} ${nutrientTarget(n, p)} ${n.unit}`).join(', '),
    supps: NUTRIENTS.filter((n) => sp[n.k]).map((n) => `${n.label} ${fmtN(sp[n.k])} ${n.unit}`).join(', '), pregnant: pregWeekNow(p) != null });
  setExtra(p, date, { ...extraOf(p, date), nutr: { sig: nutrSig(list), v } });
}

// ---------- akce ----------
const newEntryId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function addEntries(es) {
  const p = person();
  setEntries(p, dv.date, [...entriesOf(p, dv.date), ...es]);
}
const closeAdd = () => { dv.suppForm = null; stopScan(); dv.add = null; dv.edit = null; dv.suggest = null; dv.day = null; };

export async function diaryAction(a, el) {
  const { render, toast } = ctx;
  if (a === 'd-t-close' && trainingBack()) { render(); return true; }
  if (a.startsWith('d-t-')) return trainingAction(a, el, person(), dv.date);
  if (a.startsWith('d-pg-')) return pregnancyAction(a, el, person(), ctx);
  if (a === 'd-close-bg' && trainingModalOpen()) return true; // výběr/detail/návrh zavírá jen ✕
  switch (a) {
    case 'd-mode': dv.mode = el.dataset.v; render(); return true;
    case 'd-person': dv.person = el.dataset.id; render(); return true;
    case 'd-day': dv.date = shiftDay(dv.date, +el.dataset.v); render(); return true;
    case 'd-add': dv.suggest = null; dv.edit = null; dv.add = { meal: el.dataset.meal, tab: 'search', q: '' }; render(); setTimeout(() => document.getElementById('d-q')?.focus(), 50); return true;
    case 'd-close-bg':
      // klepnutí vedle okna (např. při oddalování prsty) nesmí smazat rozepsané
      if (dv.edit || dv.suggest?.busy || dv.day?.text || dv.day?.busy || (dv.add && (dv.add.aiText || dv.add.q || dv.add.pick || dv.add.manual?.name || dv.add.tab === 'scan'))) return true;
      closeAdd(); render(); return true;
    case 'd-close': closeAdd(); render(); return true;
    case 'd-tab':
      stopScan(); Object.assign(dv.add, { tab: el.dataset.v, msg: '' }); render();
      if (el.dataset.v === 'scan') startScan();
      return true;
    case 'd-search': case 'd-more': {
      const A = dv.add; // výsledek patří do okna, ve kterém se hledalo (mezitím mohlo být zavřené)
      const more = a === 'd-more';
      const q = more ? A.q : document.getElementById('d-q').value.trim();
      A.q = q; if (!q) return true;
      A.page = more ? (A.page || 1) + 1 : 1;
      A.busy = true; if (!more) A.results = null; A.msg = ''; render();
      try {
        const r = await searchOff(q, A.page);
        const seen = new Set((more ? A.results || [] : []).map((f) => f.id));
        A.results = [...(more ? A.results || [] : []), ...r.items.filter((f) => !seen.has(f.id))];
        A.more = r.more;
      } catch (e) { A.msg = e.message; A.results = A.results || []; }
      A.busy = false; render(); return true;
    }
    case 'd-pick': {
      const f = el.dataset.src === 'mine' ? (ctx.S().foods || []).find((x) => x.id === el.dataset.id) : el.dataset.src === 'basic' ? BASIC_FOODS.find((x) => x.id === el.dataset.id) : dv.add.results[+el.dataset.i];
      Object.assign(dv.add, { pick: f, grams: f.unitG || 100, msg: '' }); render(); return true;
    }
    case 'd-back': dv.add.pick = null; render(); return true;
    case 'd-g': dv.add.grams = +el.dataset.v; render(); return true;
    case 'd-save': {
      const f = dv.add.pick; const g = +document.getElementById('d-grams').value || dv.add.grams; const k = g / 100;
      addEntries([{ id: newEntryId(), meal: dv.add.meal, name: f.name + (f.brand ? ` (${f.brand})` : ''), grams: g, per100: f.per100, kcal: f.per100.kcal * k, p: f.per100.p * k, c: f.per100.c * k, f: f.per100.f * k, src: f.src || 'off' }]);
      rememberFood(f);
      toast(`Přidáno: ${f.name} (${Math.round(f.per100.kcal * k)} kcal)`); closeAdd(); render(); return true;
    }
    case 'd-manual': {
      const v = (k) => +String(document.getElementById(`d-m-${k}`).value).replace(',', '.') || 0;
      const name = document.getElementById('d-m-name').value.trim();
      if (!name || !v('kcal')) { dv.add.msg = 'Vyplň aspoň název a kcal na 100 g.'; render(); return true; }
      const food = { id: 'own-' + (dv.add.manual?.barcode || newEntryId()), barcode: dv.add.manual?.barcode, src: 'own', name, brand: dv.add.manual?.brand || '', per100: { kcal: v('kcal'), p: v('p'), c: v('c'), f: v('f') }, unitG: v('unit') || null, unitLabel: v('unit') ? 'kus' : null };
      rememberFood(food);
      Object.assign(dv.add, { pick: food, grams: food.unitG || 100, msg: '' }); render(); return true;
    }
    case 'd-ai': {
      const A = dv.add;
      const text = document.getElementById('d-ai-text').value.trim();
      A.aiText = text; if (!text) return true;
      A.busy = true; A.msg = ''; render();
      try { A.aiResult = await ctx.estimate(text); } catch (e) { A.msg = e.message; }
      A.busy = false; render(); return true;
    }
    case 'd-ai-prefix': {
      const ta = document.getElementById('d-ai-text');
      if (!ta.value.startsWith(el.dataset.v)) ta.value = el.dataset.v + ta.value.replace(/^(McDonald's|KFC|V restauraci|Oběd v jídelně): /, '');
      dv.add.aiText = ta.value; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); return true;
    }
    case 'd-ai-save':
      addEntries(dv.add.aiResult.map((x) => ({ id: newEntryId(), meal: dv.add.meal, name: x.name, grams: x.grams, per100: x.grams ? { kcal: (x.kcal / x.grams) * 100, p: (x.p / x.grams) * 100, c: (x.c / x.grams) * 100, f: (x.f / x.grams) * 100 } : null, kcal: x.kcal, p: x.p, c: x.c, f: x.f, src: 'ai' })));
      toast('Přidáno ✨'); closeAdd(); render(); return true;
    case 'd-plan': {
      const r = ctx.getRecipe(el.dataset.id); const p = person(); const f = personFactor(p, r);
      addEntries([{ id: newEntryId(), meal: 'obed', name: r.name, portion: Math.round(f * 100) / 100, perPortion: { kcal: r.kcal, p: r.p, c: r.c, f: r.f }, kcal: r.kcal * f, p: r.p * f, c: r.c * f, f: r.f * f, src: 'recipe', ref: r.id }]);
      toast(`Oběd přidán (${Math.round(r.kcal * f)} kcal)`); render(); return true;
    }
    case 'd-edit': dv.edit = el.dataset.id; render(); return true;
    case 'd-quick': {
      const q = dv.quick[el.dataset.meal]?.[+el.dataset.i]; if (!q) return true;
      const { id: _id, ...rest } = q;
      addEntries([{ ...rest, id: newEntryId(), meal: el.dataset.meal }]);
      toast(`Přidáno: ${q.name} (${Math.round(q.kcal)} kcal)`); render(); return true;
    }
    case 'd-day-open': closeAdd(); dv.day = { text: '' }; render(); setTimeout(() => document.getElementById('d-day-text')?.focus(), 50); return true;
    case 'd-day-go': {
      const D = dv.day;
      const text = document.getElementById('d-day-text').value.trim();
      D.text = text; if (!text) return true;
      D.busy = true; D.err = ''; render();
      const today = ctx.todayISO(); const dayIdx = (new Date(dv.date + 'T12:00:00').getDay() + 6) % 7;
      const st = ctx.S(); const inWeek = dv.date >= shiftDay(today, -((new Date(today + 'T12:00:00').getDay() + 6) % 7)) && dv.date <= shiftDay(today, 6 - ((new Date(today + 'T12:00:00').getDay() + 6) % 7));
      const r = inWeek && st.plan[dayIdx] ? ctx.getRecipe(st.plan[dayIdx]) : null;
      const f = r ? personFactor(person(), r) : 1;
      const planned = r ? { name: r.name, kcal: r.kcal * f, p: r.p * f, c: r.c * f, f: r.f * f } : null;
      try { D.items = await ctx.estimateDay({ text, planned }); } catch (e) { D.err = e.message; }
      D.busy = false; render(); return true;
    }
    case 'd-day-rm': dv.day.items.splice(+el.dataset.i, 1); render(); return true;
    case 'd-day-save': {
      const its = dv.day.items || [];
      addEntries(its.map((x) => ({ id: newEntryId(), meal: x.meal, name: x.name, grams: x.grams, per100: x.grams ? { kcal: (x.kcal / x.grams) * 100, p: (x.p / x.grams) * 100, c: (x.c / x.grams) * 100, f: (x.f / x.grams) * 100 } : null, kcal: x.kcal, p: x.p, c: x.c, f: x.f, src: 'ai' })));
      toast(`📝 Přidáno ${its.length} položek (${Math.round(its.reduce((a, x) => a + x.kcal, 0))} kcal)`); closeAdd(); render(); return true;
    }
    case 'd-nutr-week': {
      const p = person(); const todo = weekNutr(p).todo;
      dv.nutrBusy = true; dv.nutrErr = ''; render();
      try { for (const d of todo) await analyzeDay(p, d); } catch (e) { dv.nutrErr = e.message; }
      dv.nutrBusy = false; render(); return true;
    }
    case 'd-nutr': {
      const p = person(); if (!entriesOf(p, dv.date).length) return true;
      dv.nutrBusy = true; dv.nutrErr = ''; render();
      try { await analyzeDay(p, dv.date); } catch (e) { dv.nutrErr = e.message; }
      dv.nutrBusy = false; render(); return true;
    }
    case 'd-water': { const p = person(); const x = extraOf(p, dv.date); setExtra(p, dv.date, { ...x, water: Math.max(0, (+x.water || 0) + +el.dataset.v) }); render(); return true; }
    case 'd-supp-take': { const p = person(); const x = extraOf(p, dv.date); const skip = { ...(x.suppSkip || {}) }; if (el.checked) delete skip[el.dataset.id]; else skip[el.dataset.id] = true; setExtra(p, dv.date, { ...x, suppSkip: skip }); render(); return true; }
    case 'd-supp-new': dv.suppForm = { qty: 1, n: {} }; render(); return true;
    case 'd-supp-cancel': dv.suppForm = null; render(); return true;
    case 'd-supp-quick': case 'd-supp-save': {
      const p = person();
      let sp;
      if (a === 'd-supp-quick') { const pr = SUPP_PRESETS[+el.dataset.i]; sp = { name: pr.name, n: { ...pr.n }, qty: 1 }; }
      else {
        const v = (id) => +String(document.getElementById(id)?.value || '').replace(',', '.') || 0;
        const n = {}; NUTRIENTS.forEach((x) => { const val = v(`d-supp-${x.k}`); if (val) n[x.k] = val; });
        const name = document.getElementById('d-supp-name').value.trim();
        if (!name || !Object.keys(n).length) { toast('Vyplň název a aspoň jednu živinu'); return true; }
        sp = { name, n, qty: Math.max(1, Math.round(v('d-supp-qty')) || 1) };
      }
      sp.id = newEntryId();
      ctx.update((s) => { const me = s.settings.people.find((x) => x.id === p.id); if (me) me.supps = [...suppsOf(me), sp]; });
      dv.suppForm = null; toast(`💊 ${sp.name} – počítá se každý den`); render(); return true;
    }
    case 'd-supp-del': {
      const p = person(); const sp = suppsOf(p).find((x) => x.id === el.dataset.id);
      if (!sp || !confirm(`Odebrat doplněk „${sp.name}“?`)) return true;
      ctx.update((s) => { const me = s.settings.people.find((x) => x.id === p.id); if (me) me.supps = suppsOf(me).filter((x) => x.id !== sp.id); });
      return true;
    }
    case 'd-vit': { const p = person(); setExtra(p, dv.date, { ...extraOf(p, dv.date), vit: el.checked }); return true; }
    case 'd-weight-save': {
      const kg = +String(document.getElementById('d-weight').value).replace(',', '.');
      if (!(kg > 25 && kg < 300)) { toast('Zadej váhu v kg'); return true; }
      const p = person();
      ctx.update((s) => {
        s.weights = s.weights || {};
        const list = (s.weights[p.id] || []).filter((w) => w.d !== dv.date);
        list.push({ d: dv.date, kg }); list.sort((a, b) => a.d.localeCompare(b.d));
        s.weights[p.id] = list.slice(-400);
        const me = s.settings.people.find((x) => x.id === p.id);
        if (me) {
          if (pregWeekNow(me) != null && !me.prePregWeight) me.prePregWeight = me.weight; // výchozí váha pro těhotenský přírůstek
          if (dv.date === ctx.todayISO()) me.weight = kg;
        }
      });
      toast(`⚖️ Uloženo: ${kg} kg`); return true;
    }
    case 'd-copy': {
      const p = person(); const meal = el.dataset.meal;
      const y = entriesOf(p, shiftDay(dv.date, -1)).filter((e) => e.meal === meal).map((e) => ({ ...e, id: newEntryId() }));
      addEntries(y); toast(`📋 Zkopírováno ze včerejška (${y.length})`); render(); return true;
    }
    case 'd-combo-save': {
      const p = person(); const meal = el.dataset.meal;
      const items = entriesOf(p, dv.date).filter((e) => e.meal === meal).map(({ id, meal: _m, ...rest }) => rest);
      const name = prompt('Název jídla (např. Moje snídaně):', `Moje ${MEALS.find((m) => m.id === meal).label.toLowerCase()}`);
      if (!name) return true;
      ctx.update((s) => { s.combos = [{ id: newEntryId(), name: name.trim(), items }, ...(s.combos || [])].slice(0, 50); });
      toast(`⭐ Uloženo „${name}“ – najdeš ho v + Přidat`); return true;
    }
    case 'd-combo-add': {
      const c = (ctx.S().combos || []).find((x) => x.id === el.dataset.id); if (!c) return true;
      addEntries(c.items.map((i) => ({ ...i, id: newEntryId(), meal: dv.add.meal })));
      toast(`⭐ ${c.name} přidáno`); closeAdd(); render(); return true;
    }
    case 'd-combo-del': if (confirm('Smazat toto uložené jídlo?')) ctx.update((s) => { s.combos = (s.combos || []).filter((c) => c.id !== el.dataset.id); }); return true;
    case 'd-suggest': {
      const h = new Date().getHours();
      const meal = dv.date !== ctx.todayISO() ? 'vecere' : h < 10 ? 'snidane' : h < 12 ? 'svacina1' : h < 15 ? 'obed' : h < 18 ? 'svacina2' : 'vecere';
      dv.add = null; dv.edit = null; dv.suggest = { meal };
      return diaryAction('d-suggest-go', el);
    }
    case 'd-suggest-go': {
      const p = person(); const t = targets(p); const list = entriesOf(p, dv.date); const tot = sum(list);
      const g = dv.suggest;
      g.meal = document.getElementById('d-sug-meal')?.value || g.meal;
      g.remaining = { kcal: Math.max(0, t.kcal - tot.kcal), p: Math.max(0, t.p - tot.p), c: Math.max(0, t.c - tot.c), f: Math.max(0, t.f - tot.f) };
      g.busy = true; g.err = ''; g.options = null; render();
      const ns = nutrState(p, list);
      const supps = suppsOf(p).filter((sp) => !(ns.x.suppSkip || {})[sp.id]).map((sp) => `${sp.name} (${suppText(sp)})`).join('; ');
      const gaps = ns.saved && ns.fresh ? ns.rows.filter((r) => r.pct < 80).map((r) => `${r.n.label} ${fmtN(r.total)}/${r.t} ${r.n.unit}`).join(', ') : null;
      try { g.options = await ctx.suggest({ mealLabel: MEALS.find((m) => m.id === g.meal).label.toLowerCase(), remaining: g.remaining, eatenToday: list.map((e) => `${e.name}${e.grams ? ` ${Math.round(e.grams)} g` : ''}`).join(', '), person: p, supps, gaps }); }
      catch (e) { g.err = e.message; }
      g.busy = false; render(); return true;
    }
    case 'd-sug-add': {
      const o = dv.suggest.options[+el.dataset.i]; const meal = dv.suggest.meal;
      addEntries(o.items.map((x) => ({ id: newEntryId(), meal, name: x.name, grams: x.grams, per100: x.grams ? { kcal: (x.kcal / x.grams) * 100, p: (x.p / x.grams) * 100, c: (x.c / x.grams) * 100, f: (x.f / x.grams) * 100 } : null, kcal: x.kcal, p: x.p, c: x.c, f: x.f, src: 'ai' })));
      toast(`Přidáno: ${o.title}`); dv.suggest = null; render(); return true;
    }
    case 'd-edit-save': {
      const p = person();
      const list = entriesOf(p, dv.date).map((e) => {
        if (e.id !== dv.edit) return e;
        const meal = document.getElementById('d-edit-meal').value;
        const gEl = document.getElementById('d-edit-g'); const pEl = document.getElementById('d-edit-portion');
        if (gEl && e.per100) { const g = +gEl.value || e.grams; const k = g / 100; return { ...e, meal, grams: g, kcal: e.per100.kcal * k, p: e.per100.p * k, c: e.per100.c * k, f: e.per100.f * k }; }
        if (pEl && e.perPortion) { const f = +pEl.value || e.portion; return { ...e, meal, portion: f, kcal: e.perPortion.kcal * f, p: e.perPortion.p * f, c: e.perPortion.c * f, f: e.perPortion.f * f }; }
        return { ...e, meal };
      });
      setEntries(p, dv.date, list); dv.edit = null; render(); return true;
    }
    case 'd-del': { const p = person(); setEntries(p, dv.date, entriesOf(p, dv.date).filter((e) => e.id !== dv.edit)); dv.edit = null; render(); return true; }
  }
  return false;
}
export function diaryInput(e) {
  if (trainingInput(e)) return;
  if (e.target.id === 'd-day-text' && dv.day) dv.day.text = e.target.value;
  if (e.target.id === 'd-grams' && dv.add?.pick) {
    dv.add.grams = +e.target.value || 0;
    const f = dv.add.pick; const k = dv.add.grams / 100;
    const out = document.querySelector('.d-result');
    if (out) out.innerHTML = `<b>${Math.round(f.per100.kcal * k)} kcal</b> · B ${Math.round(f.per100.p * k)} g · S ${Math.round(f.per100.c * k)} g · T ${Math.round(f.per100.f * k)} g`;
  }
  if (!dv.add) return;
  if (e.target.id === 'd-q') {
    dv.add.q = e.target.value; dv.add.results = null; dv.add.more = false;
    const pos = e.target.selectionStart; ctx.render();
    const el = document.getElementById('d-q'); if (el) { el.focus(); el.setSelectionRange(pos, pos); }
  }
  if (e.target.id === 'd-ai-text') dv.add.aiText = e.target.value;
  const m = e.target.id?.match(/^d-m-(name|kcal|p|c|f|unit)$/);
  if (m) { dv.add.manual = dv.add.manual || {}; dv.add.manual[m[1] === 'unit' ? 'unitG' : m[1]] = e.target.value; }
}
// Fotka nutriční tabulky → zmenšit (rychlejší odeslání) → Gemini přečte hodnoty → vyplní ruční formulář.
export async function diaryChange(e) {
  if (person() && trainingChange(e, person(), dv.date)) return true;
  if (person() && pregnancyChange(e, person(), ctx)) return true;
  if (e.target.id === 'd-supp-preset' && dv.suppForm) {
    const pr = SUPP_PRESETS[+e.target.value];
    dv.suppForm = pr ? { preset: e.target.value, name: pr.name, n: { ...pr.n }, note: pr.note, qty: 1 } : { preset: '', qty: 1, n: {} };
    ctx.render(); return true;
  }
  if (e.target.id === 'd-sug-meal' && dv.suggest) { dv.suggest.meal = e.target.value; ctx.render(); return true; }
  const A = A;
  if (e.target.id === 'd-plate' && e.target.files?.[0] && A) {
    A.busy = true; A.msg = ''; ctx.render();
    try { A.aiResult = await ctx.photoEstimate(await toJpegB64(e.target.files[0], 1280), A.aiText || ''); A.photo = true; }
    catch (err) { A.msg = err.message; }
    A.busy = false; ctx.render(); return true;
  }
  if (e.target.id !== 'd-photo' || !e.target.files?.[0] || !A) return false;
  const file = e.target.files[0];
  A.busy = true; A.msg = ''; ctx.render();
  try {
    const r = await ctx.readLabel(await toJpegB64(file));
    A.manual = { ...(A.manual || {}), name: r.name, brand: r.brand, kcal: r.kcal, p: r.p, c: r.c, f: r.f, unitG: A.manual?.unitG || '' };
    A.msg = `✓ Přečteno z fotky${r.packageG ? ` (balení ${r.packageG} g)` : ''} – zkontroluj hodnoty a pokračuj.`;
  } catch (err) { A.msg = err.message; }
  A.busy = false; ctx.render();
  return true;
}
export const diaryModalOpen = () => !!(dv.add || dv.edit || dv.suggest || dv.day || trainingModalOpen());
export const diaryKeydown = (e) => { if (pregnancyKeydown(e)) return true; if (e.key === 'Enter' && e.target.id === 'd-q') { e.preventDefault(); document.querySelector('[data-action=d-search]')?.click(); return true; } return false; };
export const closeDiaryModal = () => { closeAdd(); closeTrainingModal(); };
