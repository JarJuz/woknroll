// Obrazovka Recepty a detail receptu.
import { PROTEINS } from './catalog.js';
import { personFactor, recipeFactor, anyPregnant, pregnancyWarnings } from './nutrition.js';
import { CUISINES, DAYS, DAYS_SHORT, QUICK_MIN, S, allRecipes, dealItems, deals, esc, filtered, fmtAmount, getRecipe, mainCuisine, num, portionsText, thumb, usesFryer, view } from './core.js';
import { dictation, isDictating } from './dictation.js';

export function recipeCard(r) {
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

export function viewRecipes() {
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


export function viewModal() {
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
