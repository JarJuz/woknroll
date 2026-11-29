// Obrazovka Nákup.
import { CATEGORIES } from './catalog.js';
import { frequentForShop } from './diary.js';
import { S, customAsItems, dealsUpdated, esc, fmtAmount, fmtValid, groupBy, kc, num, pol, portionsText, shoppingList, unitLabel } from './core.js';

export function viewShop() {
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
  ${(() => {
    const have = new Set((S().customItems || []).map((c) => c.name.toLowerCase()));
    const fr = frequentForShop().filter((f) => !have.has(f.name.toLowerCase()));
    return fr.length ? `<div class="shop-freq"><span class="muted small">📒 Často jíte (z deníku):</span> ${fr.map((f) => `<button class="chip small" data-action="shop-freq" data-name="${esc(f.name)}" title="${f.days}× za poslední 3 týdny">+ ${esc(f.name)}</button>`).join('')}</div>` : '';
  })()}
  <p class="muted small">Nákup ${portionsText()} · zbývá koupit <b>${left}</b> z ${buyItems.length} položek.
    ${upd ? `Akce z Kupi.cz, aktualizováno ${upd}. Ceny „~“ jsou odhad běžné ceny.` : 'Akce zatím nejsou stažené, ceny jsou jen odhad.'}
    🏠 = mám doma (příště se nebude nabízet).</p>
  ${shopsUsed.map((s) => section(s, byShop[s])).join('')}
  ${pantry.length ? section('Spíž: zkontroluj, jestli máš doma', pantry, 'pantry') : ''}
  ${home.length ? `<section class="shop-block pantry"><h3>🏠 Máte doma <span class="muted">${pol(home.length)} · nekupuje se</span></h3>
    <div class="home-list">${home.map((i) => `<button class="chip small" data-action="home" data-key="${esc(i.key)}" title="Vrátit do nákupu">${esc(i.name)} ↩</button>`).join('')}</div></section>` : ''}`;
}
