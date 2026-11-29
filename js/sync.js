// Synchronizace přes Firebase: přihlášení Googlem + jeden sdílený dokument ve Firestore.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut as fbSignOut } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, onSnapshot, setDoc, updateDoc, FieldPath, deleteField } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js';
import { firebaseConfig, HOUSEHOLD_DOC } from './firebase-config.js';
import { getState, setPushHook, applyRemote, SYNC_KEYS } from './store.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Offline paměť: data jsou dostupná bez signálu a změny se odešlou po připojení.
let db;
// ignoreUndefinedProperties: pole s hodnotou undefined (např. „netěhotná“) jinak shodí celý zápis
try { db = initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
catch { db = initializeFirestore(app, { ignoreUndefinedProperties: true }); }
const ref = doc(db, ...HOUSEHOLD_DOC.split('/'));

export const sync = { status: 'off', user: null, msg: '' };
let notify = () => {};
let unsub = null;
let ready = false;
// Čekající změny: cesta → hodnota. Mapy (odškrtnuté, mám doma, hodnocení…) po jednotlivých záznamech,
// aby dva telefony upravující současně různé položky nepřepsaly jeden druhému celou mapu.
const MAP_KEYS = new Set(['checked', 'atHome', 'shopOverride', 'ratings', 'cooked', 'lastPlanned', 'replaced', 'spend', 'weights', 'pregnancy']);
const DEL = Symbol('delete');
let pending = new Map();
let timer = null;
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);

const set = (status, msg = '') => { sync.status = status; sync.msg = msg; notify(sync); };

const clean = (o) => JSON.parse(JSON.stringify(o)); // pryč s undefined
function flush() {
  if (!ready || !pending.size) return; // před prvním načtením z cloudu nic neodesíláme (ani nezahazujeme)
  const args = [];
  for (const { path, value } of pending.values()) args.push(new FieldPath(...path), value === DEL || value === undefined ? deleteField() : clean(value));
  pending = new Map();
  set(navigator.onLine ? 'saving' : 'offline');
  updateDoc(ref, ...args).then(() => set('ok')).catch((e) => set('error', e.code === 'permission-denied' ? 'Tento účet nemá přístup.' : e.message));
}

setPushHook((changes, prev = {}) => {
  if (!sync.user) return;
  for (const [k, v] of Object.entries(changes)) {
    const old = prev[k];
    if (pending.has(k)) { pending.get(k).value = v; continue; } // celá hodnota už čeká – jen ji aktualizuj
    if (MAP_KEYS.has(k) && isObj(v) && isObj(old)) {
      for (const sk of new Set([...Object.keys(old), ...Object.keys(v)])) {
        if (JSON.stringify(old[sk]) === JSON.stringify(v[sk])) continue;
        pending.set(`${k}\u0000${sk}`, { path: [k, sk], value: v[sk] === undefined ? DEL : v[sk] });
      }
    } else {
      for (const pk of [...pending.keys()]) if (pk.startsWith(`${k}\u0000`)) pending.delete(pk);
      pending.set(k, { path: [k], value: v });
    }
  }
  clearTimeout(timer);
  timer = setTimeout(flush, 400);
});
// Data z cloudu + naše ještě neodeslané změny (ať je příchozí snímek nepřepíše)
function withPending(data) {
  const out = { ...data };
  for (const { path, value } of pending.values()) {
    if (path.length === 1) out[path[0]] = value;
    else { const m = out[path[0]] = { ...(isObj(out[path[0]]) ? out[path[0]] : {}) }; if (value === DEL) delete m[path[1]]; else m[path[1]] = value; }
  }
  return out;
}

export function initSync(onChange) {
  notify = onChange;
  onAuthStateChanged(auth, (user) => {
    sync.user = user ? { email: user.email, name: user.displayName, photo: user.photoURL } : null;
    ready = false;
    if (unsub) { unsub(); unsub = null; }
    if (!user) return set('off');
    set('loading');
    unsub = onSnapshot(ref, (snap) => {
      // Snímek s naším čekajícím zápisem už ten zápis obsahuje – nepřeskakovat ho, jinak by se ztratila
      // změna z druhého telefonu, která přišla ve stejnou chvíli (po potvrzení zápisu už další snímek nepřijde).
      if (!snap.exists() && snap.metadata.fromCache) return; // bez signálu nevíme, jestli dokument v cloudu je – počkáme
      if (!snap.exists()) {
        // první zařízení: nahraj do cloudu, co je v něm teď
        const s = getState();
        setDoc(ref, clean(Object.fromEntries(SYNC_KEYS.map((k) => [k, s[k]])))).then(() => { ready = true; set('ok'); })
          .catch((e) => set('error', e.code === 'permission-denied' ? 'Tento účet nemá přístup.' : e.message));
        return;
      }
      const first = !ready;
      ready = true;
      applyRemote(withPending(snap.data()));
      if (first && pending.size) flush(); // změny udělané před připojením
      if (!snap.metadata.hasPendingWrites) set(snap.metadata.fromCache && !navigator.onLine ? 'offline' : 'ok');
    }, (e) => set('error', e.code === 'permission-denied' ? `Účet ${user.email} nemá přístup.` : e.message));
  });
}

export async function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') return signInWithRedirect(auth, provider);
    if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') set('error', e.message);
  }
}
export const signOut = () => fbSignOut(auth);

// ---------- deník jídla: jeden dokument na měsíc (households/domov/diary/RRRR-MM) ----------
const diaryRef = (ym) => doc(db, ...HOUSEHOLD_DOC.split('/'), 'diary', ym);
export function watchDiary(ym, cb) {
  return onSnapshot(diaryRef(ym), (snap) => cb(snap.exists() ? snap.data() : {}, null, snap.metadata.fromCache),
    (e) => cb({}, e.code === 'permission-denied' ? 'perm' : e.message));
}
// Hodnotu u klíče nahradit celou (setDoc s merge by v ní nechal smazaná vnořená pole, např. odškrtnutý doplněk)
export const saveDiary = (ym, key, entries) => updateDoc(diaryRef(ym), new FieldPath(key), clean(entries ?? null))
  .catch((e) => (e.code === 'not-found' ? setDoc(diaryRef(ym), clean({ [key]: entries ?? null }), { merge: true }) : Promise.reject(e)));

window.addEventListener('online', () => { if (sync.user) set(sync.status === 'offline' ? 'ok' : sync.status); });
window.addEventListener('offline', () => { if (sync.user) set('offline'); });
