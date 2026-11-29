// Service worker: appka funguje i bez signálu (např. v obchodě).
// - soubory appky: nejdřív síť (ať je vždy nejnovější verze), bez signálu z uložené kopie
// - knihovna Firebase (verzovaná URL): z uložené kopie
// - fotky jídel: z uložené kopie, na pozadí se obnoví
// Firestore, Gemini a vyhledávání fotek jdou mimo service worker (Firestore má vlastní offline paměť).
const APP = 'woknroll-app-v15';
const IMG = 'woknroll-img-v1';
const FB = 'https://www.gstatic.com/firebasejs/13.3.0/';
const MODULES = ['app', 'ai', 'store', 'sync', 'catalog', 'seed', 'tips', 'nutrition', 'diary', 'version', 'core', 'view-recipes', 'view-week',
  'view-shop', 'view-tips', 'view-settings', 'cook', 'dictation', 'training', 'exercises', 'foods-basic', 'exercise-steps-cs', 'pregnancy', 'backup', 'firebase-config'];
const PRECACHE = [
  './', 'index.html', 'manifest.json', 'css/app.css', 'data/deals.json',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/logo.svg',
  ...MODULES.map((m) => `js/${m}.js`),
  FB + 'firebase-app.js', FB + 'firebase-auth.js', FB + 'firebase-firestore.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => Promise.all(PRECACHE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![APP, IMG].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

// Když síť jednou selže, chvíli bereme vše z uložené kopie – jinak by se při slabém signálu
// mohly smíchat soubory nové a staré verze a appka by se nenačetla.
let offlineUntil = 0;
async function networkFirst(req) {
  const cache = await caches.open(APP);
  if (Date.now() < offlineUntil) {
    const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await cache.match('index.html'));
    if (hit) return hit;
  }
  try {
    const res = await Promise.race([fetch(req, { cache: 'no-cache' }), timeout(5000)]);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    offlineUntil = Date.now() + 30000;
    const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await cache.match('index.html'));
    return hit || new Response('Offline', { status: 503 });
  }
}
async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}
async function staleWhileRevalidate(req) {
  const cache = await caches.open(IMG);
  const hit = await cache.match(req);
  const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (req.cache === 'no-store' || req.cache === 'reload') return; // kontrola verze a vynucené obnovení jdou přímo na síť
    return e.respondWith(networkFirst(req));
  }
  if (req.url.startsWith(FB)) return e.respondWith(cacheFirst(req, APP));
  if (/staticflickr\.com$|^api\.openverse\.org$/.test(url.hostname) && (req.destination === 'image' || /\/thumb\/|\.jpe?g$/.test(url.pathname))) {
    return e.respondWith(staleWhileRevalidate(req));
  }
});
