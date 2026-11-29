// Synchronizace přes Firebase: přihlášení Googlem + jeden sdílený dokument ve Firestore.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut as fbSignOut } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, onSnapshot, setDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js';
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
let pending = {};
let timer = null;

const set = (status, msg = '') => { sync.status = status; sync.msg = msg; notify(sync); };

const clean = (o) => JSON.parse(JSON.stringify(o)); // pryč s undefined
function flush() {
  const changes = clean(pending); pending = {};
  if (!ready || !Object.keys(changes).length) return;
  set(navigator.onLine ? 'saving' : 'offline');
  updateDoc(ref, changes).then(() => set('ok')).catch((e) => set('error', e.code === 'permission-denied' ? 'Tento účet nemá přístup.' : e.message));
}

setPushHook((changes) => {
  if (!sync.user) return;
  Object.assign(pending, changes);
  clearTimeout(timer);
  timer = setTimeout(flush, 400);
});

export function initSync(onChange) {
  notify = onChange;
  onAuthStateChanged(auth, (user) => {
    sync.user = user ? { email: user.email, name: user.displayName, photo: user.photoURL } : null;
    ready = false;
    if (unsub) { unsub(); unsub = null; }
    if (!user) return set('off');
    set('loading');
    unsub = onSnapshot(ref, (snap) => {
      if (snap.metadata.hasPendingWrites) return; // náš vlastní rozepsaný zápis
      if (!snap.exists() && snap.metadata.fromCache) return; // bez signálu nevíme, jestli dokument v cloudu je – počkáme
      if (!snap.exists()) {
        // první zařízení: nahraj do cloudu, co je v něm teď
        const s = getState();
        setDoc(ref, clean(Object.fromEntries(SYNC_KEYS.map((k) => [k, s[k]])))).then(() => { ready = true; set('ok'); })
          .catch((e) => set('error', e.code === 'permission-denied' ? 'Tento účet nemá přístup.' : e.message));
        return;
      }
      ready = true;
      applyRemote(snap.data());
      set(snap.metadata.fromCache && !navigator.onLine ? 'offline' : 'ok');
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
  return onSnapshot(diaryRef(ym), (snap) => { if (!snap.metadata.hasPendingWrites) cb(snap.exists() ? snap.data() : {}); },
    (e) => cb({}, e.code === 'permission-denied' ? 'perm' : e.message));
}
export const saveDiary = (ym, key, entries) => setDoc(diaryRef(ym), clean({ [key]: entries }), { merge: true });

window.addEventListener('online', () => { if (sync.user) set(sync.status === 'offline' ? 'ok' : sync.status); });
window.addEventListener('offline', () => { if (sync.user) set('offline'); });
