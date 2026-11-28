// Stav aplikace. Zatím localStorage; ve 2. fázi se napojí Firebase (sync Mac <-> mobil).
const KEY = 'woknroll-v1';

export const DEFAULT_SETTINGS = {
  portions: 2,
  geminiKey: '',
  geminiModel: 'auto',
  pexelsKey: '',
  shops: ['Lidl', 'Tesco', 'Billa', 'Penny'],
  avoid: 'houby, žampiony, hřiby, shiitake, hlíva, mušle, slávky, kalamáry, chobotnice, sépie, hřebenatky, ústřice, krab, humr, langusta',
  likes: 'asijská kuchyně, brambory, těstoviny, steaky, kuřecí prsa, málo omáček, hodně bílkovin, snadné recepty z běžných surovin',
};

const empty = () => ({
  settings: { ...DEFAULT_SETTINGS },
  aiRecipes: [],      // vygenerované recepty
  favs: [],           // id oblíbených
  hidden: [],         // id receptů, které nechceme
  images: {},         // id receptu -> URL fotky
  plan: [null, null, null, null, null, null, null], // Po..Ne -> id receptu
  checked: {},        // klíč položky nákupu -> true
  shopOverride: {},   // klíč položky -> obchod
});

let state;
try {
  const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
  state = raw ? { ...empty(), ...raw, settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}), ...(raw.settings?.geminiModel?.startsWith('gemini-2') ? { geminiModel: 'auto' } : {}) } } : empty();
} catch {
  state = empty();
}

const listeners = new Set();
export const getState = () => state;
export function update(fn, { silent = false } = {}) {
  fn(state);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  if (!silent) listeners.forEach((l) => l(state));
}
export const subscribe = (l) => listeners.add(l);
