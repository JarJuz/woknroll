// Režim vaření: kroky, časovače, nezhasínání obrazovky.
import { recipeFactor, anyPregnant, pregnancyWarnings } from './nutrition.js';
import { S, esc, fmtAmount, getRecipe, toast, view } from './core.js';

// ---------- režim vaření ----------
export const timers = []; // {id, label, end, done}
export let wakeLock = null;
export let audioCtx = null;
export function minutesIn(step) {
  const out = [];
  const re = /(\d+)(?:\s*[–-]\s*(\d+))?\s*(minut|min|hodin|hod)/gi;
  let m;
  while ((m = re.exec(step))) {
    const n = +(m[2] || m[1]) * (/^ho/i.test(m[3]) ? 60 : 1);
    if (n > 0 && n <= 240 && !out.includes(n)) out.push(n);
  }
  return out;
}
export function viewCook() {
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
export function timersHtml() {
  return timers.map((t) => {
    const left = Math.max(0, Math.round((t.end - Date.now()) / 1000));
    return `<div class="timer ${t.done ? 'done' : ''}"><span>${esc(t.label)}</span><b>${t.done ? 'Hotovo!' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</b><button class="icon small" data-action="timer-del" data-id="${t.id}">✕</button></div>`;
  }).join('');
}
export function unlockAudio() { try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); } catch {} }
export function beep() {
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
export function updateTimers() {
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
export async function setWakeLock(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && view.cook) setWakeLock(true); });
