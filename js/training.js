// 🏋️ Trénink v Deníku: cviky podle partií, série × opakování × váha, minulý výkon, rekordy, pauza mezi sériemi,
// detail cviku (fotky, postup, video), návrh tréninku přes Gemini (bezpečný i v těhotenství).
// Uložení: stejné úložiště jako deník (klíč „idOsoby|datum|w“).
import { PARTS, exByKey, imgUrl, DB_BASE, PREG_LABEL, PREG_NOTE, est1RM, allExercises, setCustomExercises, BUILTIN_TEMPLATES, isHold, BARS, platesPerSide } from './exercises.js';
import { pregWeekNow, trimester } from './nutrition.js';
import { STEPS_CS } from './exercise-steps-cs.js';
import { timers, updateTimers, unlockAudio } from './cook.js';

let ctx = null; // z diary.js: S, esc, num, toast, render, todayISO, getRaw, setRaw, keys, lineChart, suggestWorkout, translate
export const initTraining = (c) => { ctx = c; setCustomExercises(c.S().customExercises); }; // vlastní cviky hned (kcal z kardia do cíle dne)
const tv = { pick: null, detail: null, suggest: null, plates: null, rest: 90 };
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

// ---------- tréninkové dny (šablony) ----------
function templatesFor(p) {
  const own = (ctx.S().wtemplates || []).filter((t) => t.pid === p.id);
  const builtin = BUILTIN_TEMPLATES.filter((t) => !t.preg || (preg(p) && (!t.tri || t.tri.includes(trimester(pregWeekNow(p)))))); // těhotenské sestavy jen pro aktuální trimestr
  return [...own, ...builtin.map((t) => ({ ...t, builtin: true }))];
}
const maxReps = (plan) => { const n = String(plan || '').match(/\d+/g); return n ? Math.max(...n.map(Number)) : 0; };

// ---------- progresivní přetížení: návrh dnešní váhy podle minula ----------
function overload(ex, it, last) {
  if (!last || ex.cardio || isHold(ex)) return null;
  const done = (last.item.sets || []).filter((s) => +s.r);
  if (!done.length) return null;
  const kgs = done.map((s) => +s.kg || 0); const top = Math.max(...kgs);
  // pracovní série = ty s nejvyšší váhou (rozcvičkové s menší váhou se nepočítají)
  const work = top ? done.filter((s) => +s.kg === top) : done;
  const reps = work.map((s) => +s.r);
  // cíl: z plánu šablony, jinak podle stylu – síla (do 6 opak.) → 6, objem (7–10) → 10, vytrvalost (11+) → 15
  const typical = Math.max(...reps);
  const target = maxReps(it.sets?.[0]?.plan) || maxReps(last.item.sets?.[0]?.plan) || (typical <= 6 ? typical : typical <= 10 ? 10 : 15); // síla: cíl = tvůj počet (5×5, 6×3…)
  const allHit = reps.every((r) => r >= target);
  const fmt = (x) => String(x).replace('.', ',');
  if (!top) return allHit ? { text: `📈 Minule všechny série na ${target}+ opakování – přidej 1–2 opakování nebo zátěž.` } : null;
  const step = ['nohy', 'hyzde'].includes(ex.part) || /Deadlift|Squat|Leg_Press/.test(ex.key) ? 5 : ['biceps', 'triceps', 'ramena'].includes(ex.part) ? 1 : 2.5;
  if (allHit) return { kg: top + step, top, text: `📈 Minule ${reps.join(', ')} opak. s ${fmt(top)} kg (cíl ${target}) – zkus dnes ${fmt(top + step)} kg.` };
  return { kg: top, top, text: `🎯 Zůstaň na ${fmt(top)} kg a zkus přidat opakování (minule ${reps.join(', ')}, cíl ${target}). Pak přidáme váhu.` };
}

// ---------- odhad kalorií ----------
export function burnedFor(p, date) { const w = workout(p, date); return +w.kcalWatch > 0 ? +w.kcalWatch : w.items.length ? kcalOf(p, w) : 0; }
function kcalOf(p, w) {
  const kg = +p.weight || 75;
  let k = 0;
  for (const it of w.items) {
    const ex = exByKey(it.key) || (it.cardio || !it.sets ? { cardio: it.cardio || 5 } : null);
    if (ex?.cardio) k += (ex.cardio * kg * (+it.min || 0)) / 60;
    else k += (5 * kg * ((it.sets || []).filter((s) => +s.r).length * 2.5)) / 60; // ~2,5 min na sérii vč. pauzy, MET 5
  }
  return Math.round(k);
}

// ---------- obrazovka ----------
export function viewTraining(p, date) {
  const { esc, num } = ctx;
  setCustomExercises(ctx.S().customExercises);
  const w = workout(p, date);
  const tpls = templatesFor(p);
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
      <button class="btn" data-action="d-t-plates">🧮 Kotouče</button>
      <label class="rest-sel">Pauza <select id="t-rest">${[60, 90, 120, 180].map((s) => `<option value="${s}" ${tv.rest === s ? 'selected' : ''}>${s} s</option>`).join('')}</select></label>
    </div>
    ${isPreg ? '<p class="preg-note small">🤰 Cvičení v těhotenství konzultujte s lékařem. Cviky označené „nevhodné“ appka nenavrhuje; „opatrně“ = lehčí váha, bez zadržování dechu, od 2. trimestru ne dlouho vleže na zádech.</p>' : ''}
  </section>
  <section class="diary-card tpl-card">
    <h3>📋 Tréninkové dny</h3>
    <div class="tpl-list">${tpls.map((t) => `<span class="tpl"><button class="chip" data-action="d-t-tpl" data-id="${esc(t.id)}">▶ ${esc(t.name)} <span class="muted">${t.items.length}</span></button>${t.builtin ? '' : `<button class="icon small" data-action="d-t-tpl-del" data-id="${esc(t.id)}" title="Smazat">✕</button>`}</span>`).join('') || '<span class="muted small">Zatím žádný. Zapiš trénink a ulož ho tlačítkem níže.</span>'}</div>
    ${w.items.length ? '<button class="btn small" data-action="d-t-tpl-save">💾 Uložit dnešek jako tréninkový den</button>' : ''}
  </section>
  ${w.items.map((it, i) => exCard(p, date, it, i)).join('') || '<p class="empty">Zatím žádný cvik. Spusť tréninkový den, přidej cvik nebo si nech navrhnout trénink.</p>'}
  ${weekParts(p, date)}`;
}

function exCard(p, date, it, i) {
  const { esc, num } = ctx;
  const ex = exByKey(it.key) || { name: it.name || 'Cvik', part: it.cardio || !it.sets ? 'kardio' : 'bricho', cardio: it.cardio || (it.sets ? 0 : 5) };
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
  const hold = isHold(ex);
  const ov = overload(ex, it, last);
  const lastSet = (j) => { const ls = last?.item.sets?.[j]; return ls && +ls.r ? (hold ? `${ls.r} s` : +ls.kg ? `${ls.r}×${String(ls.kg).replace('.', ',')}` : `${ls.r}×`) : '–'; };
  return `<div class="ex-card">${head}
    ${last || rec ? `<p class="muted small">${last ? `Minule ${dshort(last.d)}` : ''}${rec && !hold ? `${last ? ' · ' : ''}🏆 rekord ${num(rec.kg)} kg × ${rec.r} (1RM ≈ ${Math.round(rec.v)} kg)` : ''}</p>` : ''}
    ${ov ? `<div class="overload">${esc(ov.text)}${ov.kg ? ` <button class="btn small" data-action="d-t-apply" data-i="${i}" data-kg="${ov.kg}" data-top="${ov.top}">Použít ${String(ov.kg).replace('.', ',')} kg</button>` : ''}</div>` : ''}
    <table class="sets"><thead><tr><th>#</th><th>Minule</th><th>${hold ? 'Sekund' : 'Opak.'}</th>${hold ? '' : '<th></th><th>Dnes kg</th>'}<th></th><th></th></tr></thead><tbody>
    ${(it.sets || []).map((s, j) => `<tr class="${s.done ? 'done' : ''}">
      <td>${j + 1}</td>
      <td class="last">${lastSet(j)}</td>
      <td><input type="number" inputmode="numeric" data-t="r" data-i="${i}" data-s="${j}" value="${esc(s.r ?? '')}" placeholder="${esc(s.plan ? String(s.plan).replace(/\s.*$/, '') : (last?.item.sets?.[j]?.r ?? ''))}"></td>
      ${hold ? '' : `<td>×</td>
      <td><input type="number" inputmode="decimal" step="0.5" data-t="kg" data-i="${i}" data-s="${j}" value="${esc(s.kg ?? '')}" placeholder="${esc(last?.item.sets?.[j]?.kg ?? '')}"></td>`}
      <td><button class="icon small ${s.done ? 'on' : ''}" data-action="d-t-done" data-i="${i}" data-s="${j}" title="Hotovo – spustí pauzu">✓</button></td>
      <td><button class="icon small" data-action="d-t-delset" data-i="${i}" data-s="${j}" title="Smazat sérii">✕</button></td>
    </tr>`).join('')}
    </tbody></table>
    ${it.sets?.[0]?.plan ? `<p class="muted small">Plán: ${it.sets.length}× ${esc(it.sets[0].plan)}</p>` : ''}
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

export const trainingModalOpen = () => !!(tv.pick || tv.detail || tv.suggest || tv.plates);
export const closeTrainingModal = () => { tv.pick = null; tv.detail = null; tv.suggest = null; tv.plates = null; };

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
    const list = allExercises().filter((e) => (!pk.part || e.part === pk.part) && (!pk.eq || e.eq === pk.eq) && (!q || e.name.toLowerCase().includes(q)) && !(isPreg && e.preg === 'ne'));
    return shell('Přidat cvik', `
      <input id="t-q" type="search" placeholder="Hledat cvik…" value="${esc(pk.q || '')}" class="tips-search">
      <div class="d-tabs">${[['', 'Vše'], ...PARTS.map((x) => [x.id, `${x.emoji} ${x.label}`])].map(([id, l]) => `<button class="chip small ${pk.part === id ? 'on' : ''}" data-action="d-t-part" data-v="${id}">${l}</button>`).join('')}</div>
      <div class="d-tabs">${[['', 'Kdekoli'], ['posilovna', '🏋️ Posilovna'], ['činky', '💪 Činky'], ['doma', '🏠 Doma']].map(([id, l]) => `<button class="chip small ${pk.eq === id ? 'on' : ''}" data-action="d-t-eq" data-v="${id}">${l}</button>`).join('')}</div>
      ${isPreg ? '<p class="muted small">🤰 Cviky nevhodné v těhotenství jsou skryté.</p>' : ''}
      ${pk.custom ? `<div class="custom-ex">
          <label class="fld">Název cviku<input id="t-c-name" placeholder="např. Tlaky na stroji Hammer"></label>
          <div class="row"><select id="t-c-part" class="fsel">${PARTS.map((x) => `<option value="${x.id}" ${pk.part === x.id ? 'selected' : ''}>${x.emoji} ${x.label}</option>`).join('')}</select>
            <select id="t-c-type" class="fsel"><option value="sila">Síla (opak. × kg)</option><option value="hold">Výdrž (sekundy)</option><option value="cardio">Kardio (minuty)</option></select>
            <select id="t-c-eq" class="fsel"><option value="posilovna">Posilovna</option><option value="činky">Činky</option><option value="doma">Doma</option></select></div>
          <button class="btn primary" data-action="d-t-csave">Uložit a přidat</button></div>`
        : '<button class="btn ghost small" data-action="d-t-custom">+ Vlastní cvik (chybí v seznamu)</button>'}
      <ul class="ex-list">${list.map((e) => `<li>
        <button class="ex-pick" data-action="d-t-pick" data-key="${esc(e.key)}">${e.id ? `<img src="${imgUrl(e.id, 0)}" alt="" loading="lazy">` : `<span class="ex-noimg">${PARTS.find((x) => x.id === e.part)?.emoji}</span>`}
          <span><b>${esc(e.name)}</b><span class="muted small">${PARTS.find((x) => x.id === e.part)?.label} · ${e.eq}${e.custom ? ' · vlastní' : ''}${isPreg && e.preg === 'pozor' ? ' · 🤰 opatrně' : ''}</span></span></button>
        ${e.custom ? `<button class="icon small" data-action="d-t-cdel" data-key="${esc(e.key)}" title="Smazat vlastní cvik">✕</button>` : `<button class="icon small" data-action="d-t-detail" data-key="${esc(e.key)}" data-from="pick" title="Jak na to">ℹ️</button>`}
      </li>`).join('') || '<p class="muted">Nic nenalezeno.</p>'}</ul>`);
  }
  if (tv.plates) {
    const pl = tv.plates; const r = platesPerSide(+pl.target || 0, +pl.bar);
    const COL = { 25: '#d33', 20: '#2f6fd6', 15: '#e0b020', 10: '#2f9e6b', 5: '#eee', 2.5: '#555', 1.25: '#999' };
    return shell('🧮 Kotouče na osu', `
      <div class="row"><label class="fld">Celková váha (kg)<input id="t-pl-kg" type="number" inputmode="decimal" step="0.5" value="${esc(pl.target || '')}"></label>
        <label class="fld">Osa<select id="t-pl-bar">${BARS.map((b) => `<option value="${b.kg}" ${+pl.bar === b.kg ? 'selected' : ''}>${b.label}</option>`).join('')}</select></label></div>
      <div id="t-pl-out">${platesHtml(r, pl, COL)}</div>`);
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

function platesHtml(r, pl, COL) {
  if (!+pl.target) return '<p class="muted">Zadej váhu, kterou chceš mít na ose.</p>';
  if (!r) return `<p class="err">Váha je menší než samotná osa (${pl.bar} kg).</p>`;
  return `<p><b>Na každou stranu:</b> ${r.plates.length ? r.plates.map((x) => String(x).replace('.', ',')).join(' + ') + ' kg' : 'nic, jen osa'}</p>
    <div class="bar-vis"><span class="bar-end"></span>${r.plates.map((x) => `<span class="plate" style="height:${40 + x * 2.4}px;background:${COL[x]}" title="${x} kg">${String(x).replace('.', ',')}</span>`).join('')}<span class="bar-rod"></span></div>
    ${r.missing > 0 ? `<p class="muted small">Přesně to nejde – chybí ${String(r.missing * 2).replace('.', ',')} kg (nejmenší kotouč 1,25 kg).</p>` : ''}`;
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
      const sets = ex.cardio ? undefined : (last?.item.sets?.length ? last.item.sets.map(() => ({ r: '', kg: '' })) : [{ r: '', kg: '' }, { r: '', kg: '' }, { r: '', kg: '' }]);
      w.items.push({ key: ex.key, name: ex.name, ...(ex.cardio ? { cardio: ex.cardio } : {}), ...(sets ? { sets } : { min: '' }) });
      save(p, date, w); closeTrainingModal(); toast(`+ ${ex.name}`); render(); return true;
    }
    case 'd-t-detail': {
      const key = el.dataset.key; const ex = exByKey(key);
      if (!ex) return true; // smazaný vlastní cvik
      const cs = STEPS_CS[ex.id || ex.key];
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
      const rEl = row.querySelector('[data-t=r]'), kgEl = row.querySelector('[data-t=kg]'); // u výdrží (plank) pole kg není
      s.r = rEl?.value || s.r; s.kg = kgEl?.value || s.kg;
      if (!s.r) { const ph = rEl?.placeholder; if (ph) { s.r = ph; s.kg = s.kg || kgEl?.placeholder || ''; } }
      s.done = !s.done; save(p, date, w);
      if (s.done) {
        unlockAudio();
        timers.push({ id: newId(), label: `Pauza · ${exByKey(w.items[i].key)?.name || ''}`, end: Date.now() + tv.rest * 1000, done: false });
        updateTimers(); toast(`⏱ Pauza ${tv.rest} s`);
      }
      render(); return true;
    }
    case 'd-t-suggest': tv.suggest = { parts: [], place: 'posilovna', minutes: 45 }; render(); return true;
    case 'd-t-plates': tv.plates = { target: '', bar: 20 }; render(); setTimeout(() => document.getElementById('t-pl-kg')?.focus(), 50); return true;
    case 'd-t-apply': {
      const kg = +el.dataset.kg, top = +el.dataset.top;
      const last = history(p, w.items[i].key, date)[0];
      let n = 0;
      w.items[i].sets.forEach((st, j) => {
        const lastKg = +last?.item.sets?.[j]?.kg || 0;
        const warmup = (lastKg && lastKg < top) || (+st.kg && +st.kg < top); // rozcvičková série – nech být
        if (!warmup) { st.kg = String(kg); n++; }
      });
      save(p, date, w); toast(`✓ ${String(kg).replace('.', ',')} kg do ${n} ${n === 1 ? 'série' : n < 5 ? 'sérií' : 'sérií'}`); render(); return true;
    }
    case 'd-t-tpl': {
      const t = templatesFor(p).find((x) => x.id === el.dataset.id); if (!t) return true;
      if (w.items.length && !confirm(`Přidat „${t.name}“ k dnešnímu tréninku?`)) return true;
      for (const it of t.items) {
        const ex = exByKey(it.key); if (!ex) continue;
        w.items.push(ex.cardio ? { key: ex.key, min: '' } : { key: ex.key, sets: [...Array(Math.max(1, +it.sets || 3))].map(() => ({ r: '', kg: '', plan: it.reps || '' })) });
      }
      save(p, date, w); toast(`▶ ${t.name}`); render(); return true;
    }
    case 'd-t-tpl-save': {
      const name = prompt('Název tréninkového dne (např. Nohy, Push, Full body A):', '');
      if (!name?.trim()) return true;
      const items = w.items.map((it) => {
        const ex = exByKey(it.key);
        if (ex?.cardio) return { key: it.key, sets: 1, reps: it.min ? `${it.min} min` : '' };
        const reps = (it.sets || []).map((s) => s.plan || s.r).filter(Boolean);
        return { key: it.key, sets: (it.sets || []).length || 3, reps: reps[0] ? String(reps[0]) : '' };
      });
      ctx.update((st) => {
        const list = (st.wtemplates || []).filter((t) => !(t.pid === p.id && t.name.toLowerCase() === name.trim().toLowerCase()));
        st.wtemplates = [...list, { id: newId(), pid: p.id, name: name.trim(), items }];
      });
      toast(`💾 Uloženo „${name.trim()}“ – příště ▶ v Tréninkových dnech`); return true;
    }
    case 'd-t-tpl-del': if (confirm('Smazat tento tréninkový den?')) ctx.update((st) => { st.wtemplates = (st.wtemplates || []).filter((t) => t.id !== el.dataset.id); }); return true;
    case 'd-t-custom': tv.pick.custom = true; render(); setTimeout(() => document.getElementById('t-c-name')?.focus(), 50); return true;
    case 'd-t-csave': {
      const name = document.getElementById('t-c-name').value.trim(); if (!name) return true;
      const type = document.getElementById('t-c-type').value;
      const c = { key: 'own-' + newId(), name, part: document.getElementById('t-c-part').value, eq: document.getElementById('t-c-eq').value, ...(type === 'cardio' ? { cardio: 6 } : type === 'hold' ? { hold: true } : {}) };
      ctx.update((st) => { st.customExercises = [...(st.customExercises || []), c]; }, { silent: true });
      setCustomExercises(ctx.S().customExercises);
      w.items.push(c.cardio ? { key: c.key, min: '' } : { key: c.key, sets: [{ r: '', kg: '' }, { r: '', kg: '' }, { r: '', kg: '' }] });
      save(p, date, w); closeTrainingModal(); toast(`+ ${name}`); render(); return true;
    }
    case 'd-t-cdel': if (confirm('Smazat vlastní cvik? (Záznamy v historii zůstanou.)')) { ctx.update((st) => { st.customExercises = (st.customExercises || []).filter((c) => c.key !== el.dataset.key); }); } return true;
    case 'd-t-sg-part': { const g = tv.suggest; const v = el.dataset.v; g.parts = g.parts.includes(v) ? g.parts.filter((x) => x !== v) : [...g.parts, v]; render(); return true; }
    case 'd-t-sg-go': {
      const g = tv.suggest;
      g.place = document.getElementById('t-sg-place').value; g.minutes = +document.getElementById('t-sg-min').value;
      if (!g.parts.length) { g.err = 'Vyber aspoň jednu partii.'; render(); return true; }
      g.busy = true; g.err = ''; render();
      try {
      const recent = [];
      for (let k = 1; k <= 7; k++) { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() - k); const ww = workout(p, d.toISOString().slice(0, 10)); if (ww.items.length) recent.push(`${d.toISOString().slice(0, 10)}: ${ww.items.map((x) => exByKey(x.key)?.name).join(', ')}`); }
      const allowed = allExercises().filter((e) => g.parts.includes(e.part) && (g.place === 'posilovna' || e.eq !== 'posilovna') && !(preg(p) && e.preg === 'ne'));
      g.plan = await ctx.suggestWorkout({ person: p, parts: g.parts.map((x) => PARTS.find((y) => y.id === x).label), place: g.place, minutes: g.minutes, allowed, recent, pregnant: preg(p) });
      } catch (e) { g.err = e.message || 'Návrh se nepovedl, zkus to znovu.'; }
      finally { g.busy = false; render(); }
      return true;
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
  if (t.id === 't-pl-bar') { trainingInput(e); return true; }
  if (t.id === 't-watch') { const w = workout(p, date); if (+t.value > 0) w.kcalWatch = +t.value; else delete w.kcalWatch; save(p, date, w); ctx.render(); return true; }
  if (!t.dataset?.t) return false;
  const w = workout(p, date); const it = w.items[+t.dataset.i]; if (!it) return true;
  if (t.dataset.t === 'min' || t.dataset.t === 'km') it[t.dataset.t] = t.value;
  else it.sets[+t.dataset.s][t.dataset.t] = t.value;
  save(p, date, w);
  return true;
}
export function trainingInput(e) {
  if ((e.target.id === 't-pl-kg' || e.target.id === 't-pl-bar') && tv.plates) {
    tv.plates[e.target.id === 't-pl-kg' ? 'target' : 'bar'] = e.target.value;
    const COL = { 25: '#d33', 20: '#2f6fd6', 15: '#e0b020', 10: '#2f9e6b', 5: '#eee', 2.5: '#555', 1.25: '#999' };
    const out = document.getElementById('t-pl-out'); if (out) out.innerHTML = platesHtml(platesPerSide(+tv.plates.target || 0, +tv.plates.bar), tv.plates, COL);
    return true;
  }
  if (e.target.id === 't-q' && tv.pick) {
    tv.pick.q = e.target.value;
    ctx.render();
    const el = document.getElementById('t-q'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    return true;
  }
  return false;
}
