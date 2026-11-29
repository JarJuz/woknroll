// Obrazovka Týden a měsíční přehled.
import { DAYS, QUICK_MIN, S, esc, getRecipe, isDoubleCook, kc, prepNote, thumb, todayISO } from './core.js';

export function viewWeek() {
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
export function monthStats(ym) {
  const st = S();
  // smazaný/upravený recept: použij údaje uložené v historii
  const cooked = (st.history || []).filter((h) => h.d.startsWith(ym)).map((h) => getRecipe(h.id) || (h.name ? { name: h.name, kcal: +h.kcal || 0, p: +h.p || 0 } : null)).filter(Boolean);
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
export function statsHtml() {
  const now = new Date();
  const ym = todayISO().slice(0, 7);
  const pm = new Date(now.getFullYear(), now.getMonth() - 1, 15); const prevYm = `${pm.getFullYear()}-${String(pm.getMonth() + 1).padStart(2, '0')}`;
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
