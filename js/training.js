// 🏋️ Trénink v Deníku: cviky podle partií, série × opakování × váha, minulý výkon, rekordy, pauza mezi sériemi,
// detail cviku (fotky, postup, video), návrh tréninku přes Gemini (bezpečný i v těhotenství).
// Uložení: stejné úložiště jako deník (klíč „idOsoby|datum|w“).
import { EXERCISES, PARTS, exByKey, imgUrl, DB_BASE, PREG_LABEL, PREG_NOTE, est1RM } from './exercises.js';
import { pregWeekNow } from './nutrition.js';
import { STEPS_CS } from './exercise-steps-cs.js';
import { timers, updateTimers, unlockAudio } from './cook.js';

let ctx = null; // z diary.js: S, esc, num, toast, render, todayISO, getRaw, setRaw, keys, lineChart, suggestWorkout, translate
export const initTraining = (c) => { ctx = c; };
const tv = { pick: null, detail: null, suggest: null, rest: 90 };
const wKey = (p, date) => `${p.id}|${date}|w`;
const workout = (p, date) => ctx.getRaw(wKey(p, date)) || { items: [] };
const save = (p, date, w) => ctx.setRaw(wKey(p, date), w);
const preg = (p) => pregWeekNow(p) != null;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

// ---------- historie a rekordy ----------
function history(p, key, beforeDate) {
  return ctx.keys(`${p.id}|`).filter((k) => k.endsWith('|w')).map((k) => ({ d: k.split('|')[1], w: ctx.getRaw(k) }))
    .filter((x) => x.d < beforeDate && x.w?.items?.some((i) => i.key === key && (i.sets || []).some((s) => +s.r)))
    .sort((a, b) => b.d.localeCompare(a.d))
    .map((x) => ({ d: x.d, item: x.w.items.find((i) => i.key === key) }));
}
function best(p, key) {
  let b = null;
  for (const h of history(p, key, '9999')) for (const s of h.item.sets || []) {
    const v = est1RM(+s.kg, +s.r);
    if (v && (!b || v > b.v)) b = { v, kg: +s.kg, r: +s.r, d: h.d };
  }
  return b;
}
const setsText = (sets) => (sets || []).filter((s) => +s.r).map((s) => (+s.kg ? `${s.r}×${s.kg}` : `${s.r}×`)).join(', ');
const dshort = (d) => new Date(d + 'T12:00:00').toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });

// ---------- odhad kalorií ----------
export function burnedFor(p, date) { const w = workout(p, date); return +w.kcalWatch > 0 ? +w.kcalWatch : w.items.length ? kcalOf(p, w) : 0; }
function kcalOf(p, w) {
  const kg = +p.weight || 75;
  let k = 0;
  for (const it of w.items) {
    const ex = exByKey(it.key);
    if (ex?.cardio) k += (ex.cardio * kg * (+it.min || 0)) / 60;
    else k += (5 * kg * ((it.sets || []).filter((s) => +s.r).length * 2.5)) / 60; // ~2,5 min na sérii vč. pauzy, MET 5
  }
  return Math.round(k);
}

// ---------- obrazovka ----------
export function viewTraining(p, date) {
  const { esc, num } = ctx;
  const w = workout(p, date);
  const sets = w.items.reduce((a, i) => a + (i.sets || []).filter((s) => +s.r).length, 0);
  const vol = w.items.reduce((a, i) => a + (i.sets || []).reduce((x, s) => x + (+s.r || 0) * (+s.kg || 0), 0), 0);
  const isPreg = preg(p);
  return `
  <section class="diary-card train-sum">
    <div class="stat-grid"><div><b>${w.items.length}</b><span>cviků</span></div><div><b>${sets}</b><span>sérií</span></div><div><b>${vol ? Math.round(vol).toLocaleString('cs-CZ') : '–'}</b><span>kg objem</span></div><div><b>${+w.kcalWatch > 0 ? w.kcalWatch : '~' + kcalOf(p, w)}</b><span>kcal spáleno ${+w.kcalWatch > 0 ? '⌚ hodinky' : '(odhad)'}</span></div></div>
    <label class="watch-row">⌚ Spálené kalorie podle hodinek <input id="t-watch" type="number" inputmode="numeric" placeholder="odhad ${kcalOf(p, w)}" value="${esc(w.kcalWatch ?? '')}"> kcal</label>
    <div class="row">
      <button class="btn primary" data-action="d-t-add">+ Přidat cvik</button>
      <button class="btn" data-action="d-t-suggest">💡 Navrhnout trénink</button>
      <label class="rest-sel">Pauza <select id="t-rest">${[60, 90, 120, 180].map((s) => `<option value="${s}" ${tv.rest === s ? 'selected' : ''}>${s} s</option>`).join('')}</select></label>
    </div>
    ${isPreg ? '<p class="preg-note small">🤰 Cvičení v těhotenství konzultujte s lékařem. Cviky označené „nevhodné“ appka nenavrhuje; „opatrně“ = lehčí váha, bez zadržování dechu, od 2. trimestru ne dlouho vleže na zádech.</p>' : ''}
  </section>
  ${w.items.map((it, i) => exCard(p, date, it, i)).join('') || '<p class="empty">Zatím žádný cvik. Přidej cvik nebo si nech navrhnout trénink.</p>'}
  ${weekParts(p, date)}`;
}

function exCard(p, date, it, i) {
  const { esc, num } = ctx;
  const ex = exByKey(it.key) || { name: it.name || 'Cvik', part: 'kardio' };
  const part = PARTS.find((x) => x.id === ex.part);
  const last = history(p, it.key, date)[0];
  const rec = ex.cardio ? null : best(p, it.key);
  const head = `<div class="ex-head" data-action="d-t-detail" data-key="${esc(it.key)}">
      ${ex.id ? `<img src="${imgUrl(ex.id, 0)}" alt="" loading="lazy">` : `<span class="ex-noimg">${part?.emoji || '🏋️'}</span>`}
      <div><b>${esc(ex.name)}</b><div class="muted small">${part ? `${part.emoji} ${part.label}` : ''}${preg(p) && ex.preg && ex.preg !== 'ok' ? ` · ${PREG_LABEL[ex.preg]}` : ''} · ℹ️ jak na to</div></div>
    </div>`;
  if (ex.cardio) {
    return `<div class="ex-card">${head}
      <div class="cardio-row">
        <label>Minut<input type="number" inputmode="numeric" data-t="min" data-i="${i}" value="${esc(it.min ?? '')}"></label>
        <label>Km (nepovinné)<input type="number" inputmode="decimal" step="0.1" data-t="km" data-i="${i}" value="${esc(it.km ?? '')}"></label>
      </div>
      ${last ? `<p class="muted small">Minule ${dshort(last.d)}: ${last.item.min || '?'} min${last.item.km ? `, ${num(last.item.km)} km` : ''}</p>` : ''}
      <div class="row"><button class="btn ghost small" data-action="d-t-del" data-i="${i}">🗑 Odebrat</button></div></div>`;
  }
  return `<div class="ex-card">${head}
    ${last || rec ? `<p class="muted small">${last ? `Minule ${dshort(last.d)}: ${setsText(last.item.sets)}` : ''}${rec ? `${last ? ' · ' : ''}🏆 rekord ${num(rec.kg)} kg × ${rec.r} (1RM ≈ ${Math.round(rec.v)} kg)` : ''}</p>` : ''}
    <table class="sets"><thead><tr><th>#</th><th>Opak.</th><th></th><th>Váha kg</th><th></th><th></th></tr></thead><tbody>
    ${(it.sets || []).map((s, j) => `<tr class="${s.done ? 'done' : ''}">
      <td>${j + 1}</td>
      <td><input type="number" inputmode="numeric" data-t="r" data-i="${i}" data-s="${j}" value="${esc(s.r ?? '')}" placeholder="${esc(last?.item.sets?.[j]?.r ?? '')}"></td>
      <td>×</td>
      <td><input type="number" inputmode="decimal" step="0.5" data-t="kg" data-i="${i}" data-s="${j}" value="${esc(s.kg ?? '')}" placeholder="${esc(last?.item.sets?.[j]?.kg ?? '')}"></td>
      <td><button class="icon small ${s.done ? 'on' : ''}" data-action="d-t-done" data-i="${i}" data-s="${j}" title="Hotovo – spustí pauzu">✓</button></td>
      <td><button class="icon small" data-action="d-t-delset" data-i="${i}" data-s="${j}" title="Smazat sérii">✕</button></td>
    </tr>`).join('')}
    </tbody></table>
    <div class="row"><button class="btn small" data-action="d-t-addset" data-i="${i}">+ Série</button><button class="btn ghost small" data-action="d-t-del" data-i="${i}">🗑 Odebrat cvik</button></div>
  </div>`;
}

function weekParts(p, date) {
  const counts = {};
  for (let k = 0; k < 7; k++) {
    const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() - k);
    const w = workout(p, d.toISOString().slice(0, 10));
    for (const it of w.items) {
      const ex = exByKey(it.key); if (!ex) continue;
      counts[ex.part] = (counts[ex.part] || 0) + (ex.cardio ? 0 : (it.sets || []).filter((s) => +s.r).length) + (ex.cardio && +it.min ? 1 : 0);
    }
  }
  if (!Object.keys(counts).length) return '';
  return `<section class="diary-card"><h3>📅 Posledních 7 dní podle partií</h3>
    <div class="parts">${PARTS.map((pt) => `<div class="${counts[pt.id] ? '' : 'none'}"><span>${pt.emoji} ${pt.label}</span><b>${counts[pt.id] || 0}</b></div>`).join('')}</div>
    <p class="muted small">Počet sérií (u kardia počet tréninků). Šedé partie jsi tento týden necvičil/a.</p></section>`;
}

// ---------- okna: výběr cviku, detail, návrh ----------
let db = null; // free-exercise-db (postup cviků) – načte se až při otevření detailu
async function loadDb() {
  if (db) return db;
  db = Object.fromEntries((await (await fetch(`${DB_BASE}/dist/exercises.json`)).json()).map((e) => [e.id, e]));
  return db;
}
const LS_TR = 'veforme-translations';
const trCache = (() => { try { return JSON.parse(localStorage.getItem(LS_TR) || '{}'); } catch { return {}; } })();

export const trainingModalOpen = () => !!(tv.pick || tv.detail || tv.suggest);
export const closeTrainingModal = () => { tv.pick = null; tv.detail = null; tv.suggest = null; };

export function viewTrainingModal(p) {
  const { esc, num } = ctx;
  const shell = (title, body) => `<div class="overlay" data-action="d-close-bg"><div class="modal sheet" role="dialog"><div class="grabber"></div>
    <button class="close" data-action="d-t-close">✕</button><div class="modal-body"><h2>${title}</h2>${body}</div></div></div>`;
  const isPreg = preg(p);
  if (tv.detail) {
    const ex = exByKey(tv.detail.key); if (!ex) return '';
    const d = tv.detail;
    const hist = history(p, ex.key, '9999').reverse();
    const pts = ex.cardio ? hist.filter((h) => +h.item.min).map((h) => ({ d: h.d, v: +h.item.min })) : hist.map((h) => ({ d: h.d, v: Math.max(0, ...(h.item.sets || []).map((s) => est1RM(+s.kg, +s.r))) })).filter((x) => x.v > 0);
    const steps = trCache[ex.key] || d.steps;
    return shell(esc(ex.name), `
      ${ex.id ? `<div class="ex-imgs"><img src="${imgUrl(ex.id, 0)}" alt="Výchozí poloha"><img src="${imgUrl(ex.id, 1)}" alt="Koncová poloha"></div><p class="muted small">Výchozí a koncová poloha · fotky free-exercise-db (public domain)</p>` : ''}
      ${isPreg && ex.preg !== 'ok' ? `<p class="preg-note small">🤰 ${PREG_NOTE[ex.preg]}</p>` : ''}
      <h3>Jak na to</h3>
      ${d.loading ? '<p class="muted"><span class="spin dark"></span> Načítám postup…</p>' : steps?.length ? `<ol class="steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : '<p class="muted">Postup pro tento cvik v databázi není.</p>'}
      ${!d.cs && !trCache[ex.key] && d.steps?.length ? `<button class="btn small" data-action="d-t-translate" ${d.busy ? 'disabled' : ''}>${d.busy ? '<span class="spin dark"></span> Překládám…' : '🇨🇿 Přeložit do češtiny'}</button>` : ''}
      <p><a class="btn ghost small" href="https://www.youtube.com/results?search_query=${encodeURIComponent(`${ex.name} správná technika`)}" target="_blank" rel="noopener">▶ Videa se správnou technikou (YouTube)</a></p>
      ${pts.length ? `<h3>${ex.cardio ? 'Minuty' : 'Pokrok (odhad 1RM, kg)'}</h3>${ctx.lineChart(pts, { unit: ex.cardio ? 'min' : 'kg' })}` : ''}
      ${d.fromPicker ? `<button class="btn primary big wide" data-action="d-t-pick" data-key="${esc(ex.key)}">+ Přidat do tréninku</button>` : ''}`);
  }
  if (tv.pick) {
    const pk = tv.pick;
    const q = (pk.q || '').toLowerCase();
    const list = EXERCISES.filter((e) => (!pk.part || e.part === pk.part) && (!pk.eq || e.eq === pk.eq) && (!q || e.name.toLowerCase().includes(q)) && !(isPreg && e.preg === 'ne'));
    return shell('Přidat cvik', `
      <input id="t-q" type="search" placeholder="Hledat cvik…" value="${esc(pk.q || '')}" class="tips-search">
      <div class="d-tabs">${[['', 'Vše'], ...PARTS.map((x) => [x.id, `${x.emoji} ${x.label}`])].map(([id, l]) => `<button class="chip small ${pk.part === id ? 'on' : ''}" data-action="d-t-part" data-v="${id}">${l}</button>`).join('')}</div>
      <div class="d-tabs">${[['', 'Kdekoli'], ['posilovna', '🏋️ Posilovna'], ['činky', '💪 Činky'], ['doma', '🏠 Doma']].map(([id, l]) => `<button class="chip small ${pk.eq === id ? 'on' : ''}" data-action="d-t-eq" data-v="${id}">${l}</button>`).join('')}</div>
      ${isPreg ? '<p class="muted small">🤰 Cviky nevhodné v těhotenství jsou skryté.</p>' : ''}
      <ul class="ex-list">${list.map((e) => `<li>
        <button class="ex-pick" data-action="d-t-pick" data-key="${esc(e.key)}">${e.id ? `<img src="${imgUrl(e.id, 0)}" alt="" loading="lazy">` : `<span class="ex-noimg">${PARTS.find((x) => x.id === e.part)?.emoji}</span>`}
          <span><b>${esc(e.name)}</b><span class="muted small">${PARTS.find((x) => x.id === e.part)?.label} · ${e.eq}${isPreg && e.preg === 'pozor' ? ' · 🤰 opatrně' : ''}</span></span></button>
        <button class="icon small" data-action="d-t-detail" data-key="${esc(e.key)}" data-from="pick" title="Jak na to">ℹ️</button>
      </li>`).join('') || '<p class="muted">Nic nenalezeno.</p>'}</ul>`);
  }
  if (tv.suggest) {
    const g = tv.suggest;
    return shell('💡 Návrh tréninku', `
      <p class="muted small">Co chceš cvičit?</p>
      <div class="d-tabs">${PARTS.map((x) => `<button class="chip small ${g.parts.includes(x.id) ? 'on' : ''}" data-action="d-t-sg-part" data-v="${x.id}">${x.emoji} ${x.label}</button>`).join('')}</div>
      <div class="row">
        <select id="t-sg-place" class="fsel">${[['posilovna', '🏋️ Posilovna'], ['doma', '🏠 Doma (bez strojů)']].map(([v, l]) => `<option value="${v}" ${g.place === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select id="t-sg-min" class="fsel">${[30, 45, 60, 75].map((m) => `<option value="${m}" ${+g.minutes === m ? 'selected' : ''}>${m} min</option>`).join('')}</select>
        <button class="btn primary" data-action="d-t-sg-go" ${g.busy ? 'disabled' : ''}>${g.busy ? '<span class="spin"></span>' : 'Navrhnout'}</button>
      </div>
      ${g.err ? `<p class="err">${esc(g.err)}</p>` : ''}
      ${g.plan ? `${g.plan.note ? `<p class="small">${esc(g.plan.note)}</p>` : ''}
        <ol class="sg-list">${g.plan.items.map((it) => { const ex = exByKey(it.key); return `<li><b>${esc(ex?.name || it.key)}</b> <span class="muted">${ex?.cardio ? `${it.min || 20} min` : `${it.sets}× ${it.reps}`}</span>${it.tip ? `<div class="muted small">${esc(it.tip)}</div>` : ''}</li>`; }).join('')}</ol>
        <button class="btn primary big wide" data-action="d-t-sg-use">✓ Použít jako dnešní trénink</button>` : ''}`);
  }
  return '';
}

// ---------- akce ----------
export async function trainingAction(a, el, p, date) {
  const { render, toast } = ctx;
  const w = workout(p, date);
  const i = +el.dataset.i, j = +el.dataset.s;
  switch (a) {
    case 'd-t-add': tv.pick = { q: '', part: '', eq: '' }; render(); return true;
    case 'd-t-close': closeTrainingModal(); render(); return true;
    case 'd-t-part': tv.pick.part = el.dataset.v; render(); return true;
    case 'd-t-eq': tv.pick.eq = el.dataset.v; render(); return true;
    case 'd-t-pick': {
      const ex = exByKey(el.dataset.key);
      const last = history(p, ex.key, date)[0];
      const sets = ex.cardio ? undefined : (last?.item.sets?.length ? last.item.sets.map((s) => ({ r: '', kg: s.kg ?? '' })) : [{ r: '', kg: '' }, { r: '', kg: '' }, { r: '', kg: '' }]);
      w.items.push({ key: ex.key, ...(sets ? { sets } : { min: '' }) });
      save(p, date, w); closeTrainingModal(); toast(`+ ${ex.name}`); render(); return true;
    }
    case 'd-t-detail': {
      const key = el.dataset.key; const ex = exByKey(key);
      const cs = ex.id && STEPS_CS[ex.id];
      tv.detail = { key, fromPicker: el.dataset.from === 'pick', loading: !!ex.id && !cs && !trCache[key], steps: cs || null, cs: !!cs };
      if (tv.pick && el.dataset.from === 'pick') tv.backToPick = tv.pick;
      tv.pick = null; render();
      if (ex.id && !tv.detail.cs) { try { const d = await loadDb(); tv.detail.steps = d[ex.id]?.instructions || []; } catch { tv.detail.steps = []; } tv.detail.loading = false; render(); }
      return true;
    }
    case 'd-t-translate': {
      const d = tv.detail; d.busy = true; render();
      try { trCache[d.key] = await ctx.translate(d.steps); localStorage.setItem(LS_TR, JSON.stringify(trCache)); } catch (e) { toast(e.message); }
      d.busy = false; render(); return true;
    }
    case 'd-t-addset': { const s = w.items[i].sets; const prev = s[s.length - 1] || {}; s.push({ r: prev.r || '', kg: prev.kg || '' }); save(p, date, w); render(); return true; }
    case 'd-t-delset': w.items[i].sets.splice(j, 1); save(p, date, w); render(); return true;
    case 'd-t-del': if (confirm('Odebrat cvik z dnešního tréninku?')) { w.items.splice(i, 1); save(p, date, w); render(); } return true;
    case 'd-t-done': {
      const s = w.items[i].sets[j];
      // dotáhnout hodnoty z polí (mohly být rozepsané)
      const row = el.closest('tr');
      s.r = row.querySelector('[data-t=r]').value || s.r; s.kg = row.querySelector('[data-t=kg]').value || s.kg;
      if (!s.r) { const ph = row.querySelector('[data-t=r]').placeholder; if (ph) { s.r = ph; s.kg = s.kg || row.querySelector('[data-t=kg]').placeholder; } }
      s.done = !s.done; save(p, date, w);
      if (s.done) {
        unlockAudio();
        timers.push({ id: newId(), label: `Pauza · ${exByKey(w.items[i].key)?.name || ''}`, end: Date.now() + tv.rest * 1000, done: false });
        updateTimers(); toast(`⏱ Pauza ${tv.rest} s`);
      }
      render(); return true;
    }
    case 'd-t-suggest': tv.suggest = { parts: [], place: 'posilovna', minutes: 45 }; render(); return true;
    case 'd-t-sg-part': { const g = tv.suggest; const v = el.dataset.v; g.parts = g.parts.includes(v) ? g.parts.filter((x) => x !== v) : [...g.parts, v]; render(); return true; }
    case 'd-t-sg-go': {
      const g = tv.suggest;
      g.place = document.getElementById('t-sg-place').value; g.minutes = +document.getElementById('t-sg-min').value;
      if (!g.parts.length) { g.err = 'Vyber aspoň jednu partii.'; render(); return true; }
      g.busy = true; g.err = ''; render();
      const recent = [];
      for (let k = 1; k <= 7; k++) { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() - k); const ww = workout(p, d.toISOString().slice(0, 10)); if (ww.items.length) recent.push(`${d.toISOString().slice(0, 10)}: ${ww.items.map((x) => exByKey(x.key)?.name).join(', ')}`); }
      const allowed = EXERCISES.filter((e) => g.parts.includes(e.part) && (g.place === 'posilovna' || e.eq !== 'posilovna') && !(preg(p) && e.preg === 'ne'));
      try { g.plan = await ctx.suggestWorkout({ person: p, parts: g.parts.map((x) => PARTS.find((y) => y.id === x).label), place: g.place, minutes: g.minutes, allowed, recent, pregnant: preg(p) }); }
      catch (e) { g.err = e.message; }
      g.busy = false; render(); return true;
    }
    case 'd-t-sg-use': {
      for (const it of tv.suggest.plan.items) {
        const ex = exByKey(it.key); if (!ex) continue;
        const last = history(p, ex.key, date)[0];
        w.items.push(ex.cardio ? { key: ex.key, min: it.min || '' } : { key: ex.key, sets: [...Array(Math.max(1, Math.min(8, +it.sets || 3)))].map((_, k) => ({ r: '', kg: last?.item.sets?.[k]?.kg ?? '', plan: it.reps })) });
      }
      save(p, date, w); closeTrainingModal(); toast('💪 Trénink připraven – hodně štěstí!'); render(); return true;
    }
  }
  return false;
}
// zavření detailu otevřeného z výběru → zpět do výběru
export function trainingBack() { if (tv.detail && tv.backToPick) { tv.pick = tv.backToPick; tv.backToPick = null; tv.detail = null; return true; } return false; }

export function trainingChange(e, p, date) {
  const t = e.target;
  if (t.id === 't-rest') { tv.rest = +t.value; return true; }
  if (t.id === 't-watch') { const w = workout(p, date); if (+t.value > 0) w.kcalWatch = +t.value; else delete w.kcalWatch; save(p, date, w); ctx.render(); return true; }
  if (!t.dataset?.t) return false;
  const w = workout(p, date); const it = w.items[+t.dataset.i]; if (!it) return true;
  if (t.dataset.t === 'min' || t.dataset.t === 'km') it[t.dataset.t] = t.value;
  else it.sets[+t.dataset.s][t.dataset.t] = t.value;
  save(p, date, w);
  return true;
}
export function trainingInput(e) {
  if (e.target.id === 't-q' && tv.pick) {
    tv.pick.q = e.target.value;
    ctx.render();
    const el = document.getElementById('t-q'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    return true;
  }
  return false;
}
