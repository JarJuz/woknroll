// Obrazovka Rádce.
import { TIPS, HOW } from './tips.js';
import { esc, norm, view } from './core.js';

export function tipCard(t) {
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
export function viewTips() {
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
