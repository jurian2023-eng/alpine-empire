/* ALPINE EMPIRE – service worker (generated at build time from pwa/sw.template.js).
 * Strategy: precache the complete app shell of exactly one build under a
 * versioned cache name; serve it cache-first so the game starts offline.
 * A new build installs alongside and waits until the page asks it to take
 * over (after saving) – old and new files are never mixed. */
const VERSION = '__AE_VERSION__';
const CACHE = 'alpine-empire-' + VERSION;
const PRECACHE = __AE_PRECACHE__;
const PREFIX = 'alpine-empire-';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // cache: 'reload' bypasses the HTTP cache so a half-updated CDN cannot poison the shell
      cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;

  if (req.mode === 'navigate') {
    // app shell: the cached index.html of this exact build
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        cache.match(new URL('index.html', scope).href).then((hit) => hit || fetch(req)),
      ),
    );
    return;
  }
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)),
    ),
  );
});
