// Service worker: lets the app install and open fast/offline.
//  - /assets/* files have a hash in their name and never change: served from the cache first (instant), downloaded once.
//  - The page itself (index.html) is network-first with a 3 s limit, so updates win but a weak connection never leaves a blank screen.
// API, socket and media traffic is never cached here.
const CACHE = 'smu-shell-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/favicon.png', '/logo-icon.png'])).catch(() => {})); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
const put = (r, res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); } return res; };
self.addEventListener('fetch', (e) => {
  const r = e.request; const u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api') || u.pathname.startsWith('/socket.io') || u.pathname.startsWith('/media')) return;
  if (u.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => put(r, res))));
    return;
  }
  const net = fetch(r).then((res) => put(r, res));
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), r.mode === 'navigate' ? 3000 : 8000));
  e.respondWith(Promise.race([net, timeout]).then((res) => res || caches.match(r).then((m) => m || net))
    .catch(() => caches.match(r).then((m) => m || (r.mode === 'navigate' ? caches.match('/') : Response.error()))));
});
