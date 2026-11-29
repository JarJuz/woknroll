// 📒 Deník jídla: co kdo snědl během dne, kalorie a makra vůči cíli z profilu.
// Potraviny: Open Food Facts (hledání + čárové kódy), vlastní/nedávné potraviny, obědy z plánu, odhad přes Gemini, ručně.
// Data: localStorage (offline) + Firestore households/domov/diary/{RRRR-MM}, klíč „idOsoby|datum“.
import { dailyKcal, personFactor, pregWeekNow } from './nutrition.js';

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

const dv = { person: null, date: null, add: null, edit: null };
const iso = (d) => d.toISOString().slice(0, 10);
const shiftDay = (date, n) => { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };

export function initDiary(c) { ctx = c; }
export function setDiarySync(m) { syncApi = m; }

function person() {
  const ppl = ctx.S().settings.people || [];
  return ppl.find((p) => p.id === dv.person) || ppl[0];
}
const dayKey = (p, date) => `${p.id}|${date}`;
const entriesOf = (p, date) => cache[dayKey(p, date)] || [];

function ensureWatch(ym) {
  if (!syncApi?.sync?.user || watching[ym]) return;
  watching[ym] = syncApi.watchDiary(ym, (data, err) => {
    if (err) { syncErr = err; ctx.rerenderIf('diary'); return; }
    syncErr = '';
    let changed = false;
    for (const [k, v] of Object.entries(data)) if (JSON.stringify(cache[k]) !== JSON.stringify(v)) { cache[k] = v; changed = true; }
    if (changed) { saveLocal(); ctx.rerenderIf('diary'); }
  });
}
function setEntries(p, date, list) {
  const k = dayKey(p, date);
  cache[k] = list;
  saveLocal();
  if (syncApi?.sync?.user) syncApi.saveDiary(date.slice(0, 7), k, list).catch((e) => { syncErr = e.code === 'permission-denied' ? 'perm' : e.message; ctx.rerenderIf('diary'); });
}

// ---------- cíle ----------
export function targets(p) {
  const kcal = dailyKcal(p);
  const preg = pregWeekNow(p) != null;
  const protein = Math.round((+p.weight || 70) * (preg ? 1.2 : p.goal === 'lose' ? 1.8 : 1.4));
  const fat = Math.round((kcal * 0.3) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, p: protein, f: fat, c: carbs };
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
async function searchOff(q) {
  try {
    const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=30&langs=cs&fields=${OFF_FIELDS}`);
    if (r.ok) { const hits = ((await r.json()).hits || []).map(offFood).filter(Boolean); if (hits.length) return hits; }
  } catch {}
  const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=25&lc=cs&cc=cz&fields=${OFF_FIELDS}`).catch(() => null);
  if (!r || !r.ok) throw new Error('Databáze potravin teď neodpovídá, zkus to za chvíli (nebo použij ✨ odhad).');
  return ((await r.json()).products || []).map(offFood).filter(Boolean);
}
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
  const done = async (code) => {
    stopScan();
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
      scanner = { stop: () => controls.stop() };
    }
  } catch (e) {
    dv.add.msg = e.name === 'NotAllowedError' ? 'Appka nemá přístup ke kameře – povol ho v nastavení prohlížeče.' : `Kamera nejde spustit: ${e.message}`;
    ctx.render();
  }
}
function stopScan() { try { scanner?.stop(); } catch {} scanner = null; }

// ---------- pohledy ----------
const bar = (val, max, label, unit = 'g') => {
  const pct = max ? Math.min(100, (val / max) * 100) : 0;
  return `<div class="mbar"><div class="mbar-top"><span>${label}</span><span><b>${Math.round(val)}</b> / ${Math.round(max)} ${unit}</span></div><div class="mbar-track"><div class="mbar-fill ${val > max * 1.05 ? 'over' : ''}" style="width:${pct}%"></div></div></div>`;
};

export function viewDiary() {
  const { S, esc, num } = ctx;
  const st = S();
  const ppl = st.settings.people || [];
  const p = person();
  if (!p) return '<p class="empty">Nejdřív si v Nastavení přidej osoby.</p>';
  dv.person = p.id;
  dv.date ||= ctx.todayISO();
  ensureWatch(dv.date.slice(0, 7));
  const list = entriesOf(p, dv.date);
  const tot = sum(list);
  const t = targets(p);
  const left = t.kcal - tot.kcal;
  const today = ctx.todayISO();
  const dateLabel = dv.date === today ? 'Dnes' : dv.date === shiftDay(today, -1) ? 'Včera' : new Date(dv.date + 'T12:00:00').toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'numeric' });
  const dayIdx = (new Date(dv.date + 'T12:00:00').getDay() + 6) % 7;
  const planned = st.plan[dayIdx] && dv.date >= shiftDay(today, -dayIdx) && dv.date <= shiftDay(today, 6 - dayIdx) ? ctx.getRecipe(st.plan[dayIdx]) : null;
  const ring = Math.min(1, tot.kcal / (t.kcal || 1));
  return `
  <div class="diary-people">${ppl.map((x) => `<button class="chip ${x.id === p.id ? 'on' : ''}" data-action="d-person" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>
  <div class="diary-date">
    <button class="icon" data-action="d-day" data-v="-1">◀</button>
    <b>${esc(dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1))}</b>
    <button class="icon" data-action="d-day" data-v="1" ${dv.date >= today ? 'disabled' : ''}>▶</button>
  </div>
  ${syncErr === 'perm' ? '<p class="err">Deník se neukládá do cloudu – ve Firebase je potřeba aktualizovat pravidla (Nastavení appky to popisuje v nápovědě). Zatím se ukládá jen v tomto zařízení.</p>' : ''}
  <section class="diary-sum">
    <div class="ring" style="--p:${ring}"><div><b>${Math.round(Math.abs(left))}</b><span>${left >= 0 ? 'kcal zbývá' : 'kcal navíc'}</span></div></div>
    <div class="diary-bars">
      ${bar(tot.kcal, t.kcal, 'Energie', 'kcal')}
      ${bar(tot.p, t.p, 'Bílkoviny')}
      ${bar(tot.c, t.c, 'Sacharidy')}
      ${bar(tot.f, t.f, 'Tuky')}
    </div>
  </section>
  ${MEALS.map((m) => {
    const items = list.filter((e) => e.meal === m.id);
    const s = sum(items);
    return `<section class="meal">
      <div class="meal-head"><h3>${m.emoji} ${m.label}</h3><span class="muted">${items.length ? `${Math.round(s.kcal)} kcal` : ''}</span>
        <button class="btn small" data-action="d-add" data-meal="${m.id}">+ Přidat</button></div>
      ${m.id === 'obed' && planned && !items.some((e) => e.ref === planned.id) ? `<button class="plan-lunch" data-action="d-plan" data-id="${planned.id}">🍽️ Přidat oběd z plánu: <b>${esc(planned.name)}</b> (${num(personFactor(p, planned))}× porce ≈ ${Math.round(planned.kcal * personFactor(p, planned))} kcal)</button>` : ''}
      ${items.length ? `<ul class="entries">${items.map((e) => `<li data-action="d-edit" data-id="${esc(e.id)}">
        <span class="en-name">${esc(e.name)}${e.grams ? ` <span class="muted">${Math.round(e.grams)} g</span>` : e.portion ? ` <span class="muted">${num(e.portion)}× porce</span>` : ''}</span>
        <span class="en-kcal">${Math.round(e.kcal)} kcal</span>
        <span class="en-macro muted">B ${Math.round(e.p)} · S ${Math.round(e.c)} · T ${Math.round(e.f)}</span>
      </li>`).join('')}</ul>` : ''}
    </section>`;
  }).join('')}
  <p class="muted small">Cíl: ${t.kcal} kcal, ${t.p} g bílkovin, ${t.c} g sacharidů, ${t.f} g tuků denně (z profilu v Nastavení). Hodnoty potravin z Open Food Facts nebo odhad – berte je orientačně.</p>`;
}

export function viewDiaryModal() {
  const { esc, num, S } = ctx;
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
    body = `<label class="fld">Co jsi snědl/a? (klidně víc věcí)<textarea id="d-ai-text" rows="3" placeholder="např. 2 rohlíky s máslem a šunkou, bílý jogurt a banán">${esc(a.aiText || '')}</textarea></label>
      <button class="btn primary" data-action="d-ai" ${a.busy ? 'disabled' : ''}>${a.busy ? '<span class="spin"></span> Počítám…' : '✨ Odhadnout kalorie'}</button>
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
    body = `<div class="inline"><input id="d-q" type="search" placeholder="Hledat potravinu (tvaroh, kuřecí prsa…)" value="${esc(a.q || '')}"><button class="btn" data-action="d-search">🔍</button></div>
      ${mine.length ? `<h4>${q ? 'Tvoje potraviny' : 'Nedávné'}</h4><ul class="entries pick">${mine.map((f) => `<li data-action="d-pick" data-src="mine" data-id="${esc(f.id)}"><span class="en-name">${esc(f.name)}${f.brand ? ` <span class="muted">${esc(f.brand)}</span>` : ''}</span><span class="en-kcal">${Math.round(f.per100.kcal)} kcal/100 g</span></li>`).join('')}</ul>` : ''}
      ${a.busy ? '<p class="muted"><span class="spin dark"></span> Hledám v databázi…</p>' : ''}
      ${a.results ? (a.results.length ? `<h4>Open Food Facts</h4><ul class="entries pick">${a.results.map((f, i) => `<li data-action="d-pick" data-src="res" data-i="${i}"><span class="en-name">${esc(f.name)}${f.brand ? ` <span class="muted">${esc(f.brand)}</span>` : ''}</span><span class="en-kcal">${Math.round(f.per100.kcal)} kcal/100 g</span></li>`).join('')}</ul>` : '<p class="muted">Nic nenalezeno – zkus jiný název, čárový kód nebo ✨ odhad.</p>') : ''}`;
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

// ---------- akce ----------
const newEntryId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function addEntries(es) {
  const p = person();
  setEntries(p, dv.date, [...entriesOf(p, dv.date), ...es]);
}
const closeAdd = () => { stopScan(); dv.add = null; dv.edit = null; };

export async function diaryAction(a, el) {
  const { render, toast } = ctx;
  switch (a) {
    case 'd-person': dv.person = el.dataset.id; render(); return true;
    case 'd-day': dv.date = shiftDay(dv.date, +el.dataset.v); render(); return true;
    case 'd-add': dv.add = { meal: el.dataset.meal, tab: 'search', q: '' }; render(); setTimeout(() => document.getElementById('d-q')?.focus(), 50); return true;
    case 'd-close-bg':
      // klepnutí vedle okna (např. při oddalování prsty) nesmí smazat rozepsané
      if (dv.edit || (dv.add && (dv.add.aiText || dv.add.q || dv.add.pick || dv.add.manual?.name || dv.add.tab === 'scan'))) return true;
      closeAdd(); render(); return true;
    case 'd-close': closeAdd(); render(); return true;
    case 'd-tab':
      stopScan(); Object.assign(dv.add, { tab: el.dataset.v, msg: '' }); render();
      if (el.dataset.v === 'scan') startScan();
      return true;
    case 'd-search': {
      const q = document.getElementById('d-q').value.trim();
      dv.add.q = q; if (!q) return true;
      dv.add.busy = true; dv.add.results = null; render();
      try { dv.add.results = await searchOff(q); } catch (e) { dv.add.msg = e.message; dv.add.results = []; }
      dv.add.busy = false; render(); return true;
    }
    case 'd-pick': {
      const f = el.dataset.src === 'mine' ? (ctx.S().foods || []).find((x) => x.id === el.dataset.id) : dv.add.results[+el.dataset.i];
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
      const text = document.getElementById('d-ai-text').value.trim();
      dv.add.aiText = text; if (!text) return true;
      dv.add.busy = true; dv.add.msg = ''; render();
      try { dv.add.aiResult = await ctx.estimate(text); } catch (e) { dv.add.msg = e.message; }
      dv.add.busy = false; render(); return true;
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
  if (e.target.id === 'd-grams' && dv.add?.pick) {
    dv.add.grams = +e.target.value || 0;
    const f = dv.add.pick; const k = dv.add.grams / 100;
    const out = document.querySelector('.d-result');
    if (out) out.innerHTML = `<b>${Math.round(f.per100.kcal * k)} kcal</b> · B ${Math.round(f.per100.p * k)} g · S ${Math.round(f.per100.c * k)} g · T ${Math.round(f.per100.f * k)} g`;
  }
  if (!dv.add) return;
  if (e.target.id === 'd-q') dv.add.q = e.target.value;
  if (e.target.id === 'd-ai-text') dv.add.aiText = e.target.value;
  const m = e.target.id?.match(/^d-m-(name|kcal|p|c|f|unit)$/);
  if (m) { dv.add.manual = dv.add.manual || {}; dv.add.manual[m[1] === 'unit' ? 'unitG' : m[1]] = e.target.value; }
}
// Fotka nutriční tabulky → zmenšit (rychlejší odeslání) → Gemini přečte hodnoty → vyplní ruční formulář.
export async function diaryChange(e) {
  if (e.target.id !== 'd-photo' || !e.target.files?.[0] || !dv.add) return false;
  const file = e.target.files[0];
  dv.add.busy = true; dv.add.msg = ''; ctx.render();
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const b64 = cv.toDataURL('image/jpeg', 0.85).split(',')[1];
    const r = await ctx.readLabel(b64);
    dv.add.manual = { ...(dv.add.manual || {}), name: r.name, brand: r.brand, kcal: r.kcal, p: r.p, c: r.c, f: r.f, unitG: dv.add.manual?.unitG || '' };
    dv.add.msg = `✓ Přečteno z fotky${r.packageG ? ` (balení ${r.packageG} g)` : ''} – zkontroluj hodnoty a pokračuj.`;
  } catch (err) { dv.add.msg = err.message; }
  dv.add.busy = false; ctx.render();
  return true;
}
export const diaryModalOpen = () => !!(dv.add || dv.edit);
export const diaryKeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'd-q') { e.preventDefault(); document.querySelector('[data-action=d-search]')?.click(); return true; } return false; };
export const closeDiaryModal = () => { closeAdd(); };
