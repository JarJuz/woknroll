// Diktování do textových polí (Web Speech API).
import { render } from './core.js';

// ---------- diktování (Web Speech API; v Safari přes systémové rozpoznávání řeči) ----------
// Diktování do libovolného textového pole (vlastní recept, deník). Text se zapisuje do pole s id `target`
// a vyvolá se událost input, takže si ho uloží stav appky.
export const dictation = { on: false, rec: null, base: '', hint: '', target: 'own-text' };
export const isDictating = (target) => dictation.on && dictation.target === target;
export function startDictation(target = 'own-text') {
  if (dictation.on) stopDictation();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ta = document.getElementById(target);
  dictation.target = target;
  if (!SR) {
    dictation.hint = '🎤 Tento prohlížeč diktování neumí. Klepněte do pole a použijte mikrofon na klávesnici (na iPhonu vpravo dole vedle mezerníku).';
    render(); document.getElementById(target)?.focus(); return;
  }
  const rec = new SR();
  rec.lang = 'cs-CZ';
  rec.continuous = true;
  rec.interimResults = true;
  dictation.base = ta?.value ? ta.value.replace(/\s*$/, ' ') : '';
  const write = (text) => {
    const el = document.getElementById(dictation.target);
    if (!el) return;
    el.value = text; el.scrollTop = el.scrollHeight;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  rec.onresult = (e) => {
    let finalText = '', interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t + ' '; else interim += t;
    }
    write(dictation.base + finalText + interim);
  };
  rec.onerror = (e) => {
    if (e.error !== 'no-speech' && e.error !== 'aborted') dictation.on = false; // jinak by se onend pořád dokola restartoval
    dictation.hint = e.error === 'not-allowed' || e.error === 'service-not-allowed'
      ? '🎤 Appka nemá přístup k mikrofonu. Povolte ho v nastavení prohlížeče, nebo použijte mikrofon na klávesnici.'
      : e.error === 'no-speech' ? '' : `🎤 Diktování se přerušilo (${e.error}). Zkuste znovu, nebo použijte mikrofon na klávesnici.`;
  };
  rec.onend = () => {
    // Safari občas samo skončí po pauze – pokud jsme nezastavili, pokračujeme
    if (dictation.on && dictation.rec === rec) {
      const el = document.getElementById(dictation.target);
      dictation.base = el ? el.value.replace(/\s*$/, ' ') : dictation.base;
      try { rec.start(); return; } catch {}
    }
    dictation.on = false; dictation.rec = null; render();
  };
  try { rec.start(); } catch (e) { dictation.hint = `🎤 Diktování nejde spustit: ${e.message}`; render(); return; }
  Object.assign(dictation, { on: true, rec, hint: '' });
  render();
}
export function stopDictation() {
  if (!dictation.on) return;
  const r = dictation.rec;
  dictation.on = false; dictation.rec = null;
  try { r?.stop(); } catch {}
  render();
}
