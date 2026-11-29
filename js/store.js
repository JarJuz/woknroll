// Stav aplikace: lokálně v localStorage (funguje i offline) a po přihlášení se synchronizuje přes Firestore (sync.js).
const KEY = 'woknroll-v1';

export const DEFAULT_SETTINGS = {
  portions: 2,        // počet lidí (Gemini vymýšlí na tolik porcí, velikost porce podle profilu počítá nutrition.js)
  // Obecné výchozí profily. Skutečné údaje (jména, váha, těhotenství…) se zadávají v Nastavení a ukládají
  // se jen do soukromého Firestore / prohlížeče – NIKDY je nedávat sem do veřejného kódu.
  people: [
    { id: 'osoba1', name: 'Osoba 1', sex: 'm', age: 30, height: 178, weight: 80, activity: 1.35, goal: 'keep' },
    { id: 'osoba2', name: 'Osoba 2', sex: 'f', age: 30, height: 166, weight: 62, activity: 1.35, goal: 'keep' },
  ],
  city: '',           // kde nakupujeme (jen pro Gemini, zadává se v Nastavení)
  geminiKey: '',
  geminiModel: 'auto',
  pexelsKey: '',
  shops: ['Lidl', 'Tesco', 'Billa', 'Penny'],
  avoid: 'houby, žampiony, hřiby, shiitake, hlíva, mušle, slávky, kalamáry, chobotnice, sépie, hřebenatky, ústřice, krab, humr, langusta',
  equipment: 'horkovzdušná fritéza (používat přednostně – méně tuku), rýžovar (rýže vždy v rýžovaru, poměr 1 šálek rýže : 1,5 šálku vody), trouba, sporák (pánev, wok, hrnec)',
  likes: 'asijská kuchyně, brambory, těstoviny, steaky, kuřecí prsa, málo omáček, hodně bílkovin, snadné recepty z běžných surovin',
};

const empty = () => ({
  settings: { ...DEFAULT_SETTINGS },
  aiRecipes: [],      // vygenerované recepty
  favs: [],           // id oblíbených
  hidden: [],         // id receptů, které nechceme
  images: {},         // id receptu -> {url, credit, link} | null
  imgSkip: {},        // id receptu -> kolikátou fotku vzít
  plan: [null, null, null, null, null, null, null], // Po..Ne -> id receptu
  checked: {},        // klíč položky nákupu -> true
  shopOverride: {},   // klíč položky -> obchod
  customItems: [],    // vlastní položky nákupu {id, name, shop}
  atHome: {},         // klíč suroviny -> true (máme doma, nekupovat)
  ratings: {},        // id receptu -> 1 (chutnalo) | -1 (nechutnalo)
  lastPlanned: {},    // id receptu -> datum, kdy byl naposledy v plánu
  leftover: [false, false, false, false, false, false, false], // den = zbytky z předchozího dne
  cooked: {},         // id receptu -> kolikrát jsme ho opravdu uvařili (tlačítko Hotovo v režimu vaření)
  replaced: {},       // název suroviny -> kolikrát jsme ji v receptu nahrazovali (⇄)
  foods: [],          // nedávné / vlastní potraviny do deníku (hodnoty na 100 g)
  combos: [],         // „moje jídla“ – uložené kombinace položek deníku
  weights: {},        // idOsoby -> [{d: datum, kg}]
  wtemplates: [],     // tréninkové dny {id, pid (osoba), name, items:[{key, sets, reps}]}
  customExercises: [], // vlastní cviky {key, name, part, eq, cardio?, hold?}
  pregnancy: {},      // idOsoby -> {checks: {idVyšetření: {done, date}}}
  history: [],        // [{d: datum, id}] – uvařená jídla (pro měsíční přehled)
  spend: {},          // 'RRRR-MM' -> {spent, saved} – odškrtnuté (koupené) položky nákupu
});
export const SYNC_KEYS = Object.keys(empty());

function normalize(raw) {
  const s = { ...empty(), ...(raw || {}) };
  s.settings = { ...DEFAULT_SETTINGS, ...(raw?.settings || {}) };
  if (s.settings.geminiModel?.startsWith('gemini-2')) s.settings.geminiModel = 'auto';
  if (!Array.isArray(raw?.settings?.people)) s.settings.people = DEFAULT_SETTINGS.people.map((p) => ({ ...p }));
  // starší formát (jen násobek porce) → plný profil
  s.settings.people = s.settings.people.map((p, i) => ({
    ...(p.weight ? p : { ...(DEFAULT_SETTINGS.people[i] || DEFAULT_SETTINGS.people[1]), name: p.name || `Osoba ${i + 1}` }),
    id: p.id || `osoba${i + 1}`,
  }));
  s.settings.portions = Math.max(1, s.settings.people.length);
  s.images = {}; s.imgSkip = {}; // fotky už nepoužíváme
  if (s.settings.equipment && !/rýžovar/i.test(s.settings.equipment)) {
    const rc = 'rýžovar (rýže vždy v rýžovaru, poměr 1 šálek rýže : 1,5 šálku vody)';
    const e = s.settings.equipment.replace(/(fritéza[^,]*,)/, `$1 ${rc},`);
    s.settings.equipment = e.includes('rýžovar') ? e : `${e}, ${rc}`;
  }
  return s;
}

let state;
try { state = normalize(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { state = normalize(null); }

const listeners = new Set();
let pushHook = null; // nastaví sync.js: (změněná pole) => zápis do cloudu

export const getState = () => state;
export const subscribe = (l) => listeners.add(l);
export const setPushHook = (fn) => { pushHook = fn; };

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

export function update(fn, { silent = false } = {}) {
  const before = Object.fromEntries(SYNC_KEYS.map((k) => [k, JSON.stringify(state[k])]));
  fn(state);
  save();
  const changed = SYNC_KEYS.filter((k) => JSON.stringify(state[k]) !== before[k]);
  // předchozí hodnoty pro sync.js – u map (odškrtnuté položky…) posílá jen změněné záznamy, ať se dva telefony nepřepisují
  if (changed.length && pushHook) pushHook(Object.fromEntries(changed.map((k) => [k, state[k]])), Object.fromEntries(changed.map((k) => [k, JSON.parse(before[k] ?? 'null')])));
  if (!silent) listeners.forEach((l) => l(state));
}

// Data přišla z cloudu (od druhého zařízení) – přepíšeme lokální stav, bez zpětného zápisu.
export function applyRemote(data) {
  const next = normalize({ ...state, ...data });
  if (SYNC_KEYS.every((k) => JSON.stringify(next[k]) === JSON.stringify(state[k]))) return; // nic nového
  state = next;
  save();
  listeners.forEach((l) => l(state, { remote: true }));
}
