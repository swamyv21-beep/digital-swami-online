const CACHE = 'ds-palletooru-v11';
const ASSETS = ['/', '/manifest.webmanifest', '/icon.svg', '/ds3d.js', '/three.r169.min.js'];
const FETCH_TIMEOUT_MS = 4000;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(ASSETS.map((url) => c.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname === '/health') return;

  const isNav = e.request.mode === 'navigate';
  const cacheKey = isNav
    ? (url.pathname === '/index.html' ? '/' : url.pathname)
    : e.request;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  e.respondWith(
    fetch(e.request, {signal: controller.signal})
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(cacheKey, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(cacheKey).then((r) => {
          if (r) return r;
          if (isNav) return caches.match('/').then((home) => home || Response.error());
          return Response.error();
        })
      )
      .finally(() => clearTimeout(timer))
  );
});
