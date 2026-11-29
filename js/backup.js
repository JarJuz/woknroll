// 💾 Záloha a místo v cloudu.
// Hlavní dokument ve Firestore má limit 1 MiB – hlídáme velikost a staré nepoužívané recepty z AI průběžně promazáváme.
// Záloha = jeden JSON soubor se vším (stav appky + deník a tréninky), bez Gemini klíče.
import { getState, update, SYNC_KEYS } from './store.js';

export const DOC_LIMIT = 1024 * 1024;
const KEEP_RECIPES = 120; // nepoužívaných receptů z AI necháme nejvýš tolik (nejnovějších)

// Přibližná velikost hlavního dokumentu v cloudu (Firestore počítá podobně: názvy polí + hodnoty)
export function docSize(s = getState()) {
  return new Blob([JSON.stringify(Object.fromEntries(SYNC_KEYS.map((k) => [k, s[k]])))]).size;
}

// Recepty, které něco znamenají (oblíbené, v plánu, hodnocené, uvařené), zůstávají vždy.
export function pruneRecipes(s) {
  const keep = new Set([...(s.favs || []), ...(s.plan || []).filter(Boolean), ...Object.keys(s.ratings || {}), ...Object.keys(s.cooked || {})]);
  const others = (s.aiRecipes || []).filter((r) => !keep.has(r.id));
  if (others.length <= KEEP_RECIPES) return 0;
  // aiRecipes jsou od nejnovějšího – zahodíme nejstarší nepoužívané
  const drop = new Set(others.slice(KEEP_RECIPES).map((r) => r.id));
  s.aiRecipes = s.aiRecipes.filter((r) => !drop.has(r.id));
  s.hidden = (s.hidden || []).filter((id) => !drop.has(id));
  for (const id of drop) delete (s.lastPlanned || {})[id];
  return drop.size;
}
export function autoPrune() {
  let n = 0;
  if ((getState().aiRecipes || []).length > KEEP_RECIPES) update((s) => { n = pruneRecipes(s); }, { silent: true });
  return n;
}

const stamp = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export async function downloadBackup(diaryDump) {
  const s = getState();
  const data = {
    app: 've-forme', version: 1, created: new Date().toISOString(),
    state: { ...Object.fromEntries(SYNC_KEYS.map((k) => [k, s[k]])), settings: { ...s.settings, geminiKey: '' } },
    diary: diaryDump(),
  };
  const name = `ve-forme-zaloha-${stamp()}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  // iPhone: sdílecí nabídka → „Uložit do Souborů“ (iCloud). Jinde obyčejné stažení.
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Záloha – Ve formě' }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancel'; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

export async function readBackup(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('Soubor není záloha z této appky.'); }
  if (data?.app !== 've-forme' || !data.state) throw new Error('Soubor není záloha z této appky.');
  return data;
}
// Obnovení: stav appky se nahradí zálohou (klíč Gemini zůstane ten současný), deník a tréninky se doplní/přepíšou.
export function restoreBackup(data, diaryRestore) {
  const key = getState().settings.geminiKey;
  update((s) => {
    for (const k of SYNC_KEYS) if (k in data.state) s[k] = data.state[k];
    s.settings = { ...s.settings, geminiKey: key || data.state.settings?.geminiKey || '' };
  });
  return diaryRestore(data.diary || {});
}
