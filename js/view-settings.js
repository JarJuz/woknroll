// Obrazovka Nastavení.
import { update } from './store.js';
import { VERSION } from './version.js';
import { ACTIVITY, GOALS, LUNCH_SHARE, dailyKcal, lunchKcal, pregWeekNow, trimester } from './nutrition.js';
import { S, esc, tasteProfile } from './core.js';
import { DOC_LIMIT, docSize } from './backup.js';

export function viewSettings() {
  const s = S().settings;
  return `
  <h2>Nastavení</h2>
  <form class="settings" id="settings">
    <fieldset>
      <legend>🍽️ Kdo jí a jak velké porce</legend>
      <p class="muted">Z údajů se spočítá denní příjem a cíl na oběd (${Math.round(LUNCH_SHARE * 100)} % dne). Každý recept se pak přepočítá tak, aby porce odpovídala – u lehčího jídla víc, u vydatného méně. Orientační výpočet, nenahrazuje lékaře.</p>
      <div class="people">${(s.people || []).map((p, i) => {
        const w = pregWeekNow(p);
        return `<div class="person-card">
        <div class="pc-row"><input name="pname-${i}" value="${esc(p.name)}" placeholder="Jméno" class="pc-name">
          ${(s.people || []).length > 1 ? `<button type="button" class="icon small" data-action="person-del" data-i="${i}" title="Odebrat">✕</button>` : ''}</div>
        <div class="pc-grid">
          <label>Pohlaví<select name="psex-${i}"><option value="m" ${p.sex !== 'f' ? 'selected' : ''}>muž</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>žena</option></select></label>
          <label>Věk<input type="number" name="page-${i}" value="${esc(p.age)}" min="10" max="100" inputmode="numeric"></label>
          <label>Výška cm<input type="number" name="ph-${i}" value="${esc(p.height)}" min="100" max="230" inputmode="numeric"></label>
          <label>Váha kg<input type="number" name="pw-${i}" value="${esc(p.weight)}" min="30" max="250" step="0.5" inputmode="decimal"></label>
        </div>
        <label>Aktivita<select name="pact-${i}">${ACTIVITY.map((a) => `<option value="${a.v}" ${+p.activity === a.v ? 'selected' : ''}>${a.label}</option>`).join('')}</select></label>
        <label class="toggle"><input type="checkbox" name="paddt-${i}" ${p.addTraining !== false ? 'checked' : ''}> 🏋️ Přičítat spálené kalorie z tréninku k dennímu cíli</label>
        <label>Cíl<select name="pgoal-${i}">${Object.entries(GOALS).map(([k, g]) => `<option value="${k}" ${p.goal === k ? 'selected' : ''}>${g.label}</option>`).join('')}</select></label>
        ${p.sex === 'f' ? `<label class="toggle"><input type="checkbox" name="ppreg-${i}" ${p.preg ? 'checked' : ''}> 🤰 Těhotná${p.preg ? ` – teď ${w ?? '?'}. týden (${trimester(w) || '?'}. trimestr)` : ''}</label>
          ${p.preg ? `<label>Týden těhotenství (dnes)<input type="number" name="pweek-${i}" value="${w ?? ''}" min="1" max="42" inputmode="numeric"></label>` : ''}` : ''}
        <label>Vlastní cíl kcal na oběd (nepovinné)<input type="number" name="plunch-${i}" value="${esc(p.lunchKcal || '')}" placeholder="automaticky" inputmode="numeric"></label>
        <p class="pc-sum">Denně ≈ <b>${dailyKcal(p).toLocaleString('cs-CZ')} kcal</b>${p.addTraining !== false ? ' + trénink' : ''} · oběd ≈ <b>${lunchKcal(p)} kcal</b>${w != null ? ` <span class="muted">(těhotenství: bez deficitu${trimester(w) > 1 ? ', + energie navíc' : ''})</span>` : ''}</p>
      </div>`; }).join('')}</div>
      <button type="button" class="btn ghost small" data-action="person-add">+ Přidat osobu</button>
    </fieldset>
    <label>Obchody (oddělené čárkou)<input name="shops" value="${esc(s.shops.join(', '))}"></label>
    <label>Kde nakupujete (město, pro výběr surovin)<input name="city" value="${esc(s.city || '')}" placeholder="např. vaše město"></label>
    <label>Co nejíme (AI tyto suroviny nikdy nepoužije)<textarea class="autosize" name="avoid" rows="3">${esc(s.avoid)}</textarea></label>
    <label>Co máme rádi<textarea class="autosize" name="likes" rows="2">${esc(s.likes)}</textarea></label>
    <label>Vybavení kuchyně (AI podle toho píše postup)<textarea class="autosize" name="equipment" rows="2">${esc(s.equipment || '')}</textarea></label>
    <fieldset>
      <legend>✨ Gemini (generování receptů, zdarma)</legend>
      <p class="muted">Klíč získáš na <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> (stačí osobní Google účet). Po přihlášení se uloží do vašeho sdíleného cloudu, takže ho na dalších zařízeních nemusíte zadávat znovu.</p>
      <label>API klíč<input type="password" name="geminiKey" value="${esc(s.geminiKey)}" autocomplete="off"></label>
      <label>Model (auto = zkouší postupně dostupné modely)<input name="geminiModel" value="${esc(s.geminiModel)}"></label>
    </fieldset>
    <fieldset>
      <legend>🧠 Co appka ví o vašich chutích</legend>
      ${(() => {
        const t = tasteProfile();
        const li = (label, arr) => `<p><b>${label}:</b> ${arr.length ? esc(arr.slice(0, 10).join(', ')) : '<span class="muted">zatím nic</span>'}</p>`;
        return `<p class="muted">Učí se z hodnocení 👍👎, oblíbených ♥, uvařených jídel (tlačítko „Hotovo“ v režimu vaření), skrytých receptů a surovin, které nahrazujete ⇄. Gemini to dostává s každým požadavkem a losování týdne podle toho vybírá.</p>
          ${li('Chutná vám', t.liked)}${li('Oblíbené suroviny', t.likedIngredients)}${li('Nechutná / skryté', t.disliked)}${li('Často nahrazujete', t.replaced)}`;
      })()}
    </fieldset>
    <fieldset>
      <legend>💾 Záloha a místo v cloudu</legend>
      ${(() => {
        const size = docSize(); const pct = Math.round((size / DOC_LIMIT) * 100);
        return `<div class="mbar"><div class="mbar-top"><span>Recepty, plán, nákup, nastavení</span><span><b>${Math.max(1, Math.round(size / 1024))} kB</b> z 1 024 kB (${pct} %)</span></div>
          <div class="mbar-track"><div class="mbar-fill ${pct > 85 ? 'low' : pct > 65 ? 'mid' : ''}" style="width:${Math.min(100, pct)}%"></div></div></div>
          <p class="muted small">Staré nepoužívané recepty z AI se mažou samy (oblíbené, hodnocené, uvařené a naplánované zůstávají vždy, ostatních nejnovějších ${120}). Deník a tréninky mají místo zvlášť pro každý měsíc.</p>`;
      })()}
      <div class="row"><button type="button" class="btn" data-action="backup-dl">⬇️ Stáhnout zálohu</button>
        <label class="btn ghost">⬆️ Obnovit ze zálohy<input type="file" id="backup-file" accept="application/json,.json" hidden></label></div>
      <p class="muted small">Záloha je jeden soubor se vším (recepty, plán, nákup, profily, deník, tréninky, váha) – bez Gemini klíče. Na iPhonu zvol „Uložit do Souborů“ → iCloud.</p>
    </fieldset>
    <p class="version-line">Ve formě · <b>verze ${VERSION.n}</b> · ${new Date(VERSION.date.replace(' ', 'T')).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
      <button type="button" class="btn ghost small" data-action="check-update">🔄 Zkontrolovat aktualizaci</button></p>
    <div class="row"><button class="btn primary" type="submit">Uložit</button>
    <button class="btn ghost" type="button" data-action="unhide">Obnovit skryté recepty (${S().hidden.length})</button></div>
  </form>`;
}
