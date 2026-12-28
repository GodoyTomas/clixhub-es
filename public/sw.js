const CACHE_NAME = 'clixhub-es-v5';
const CORE_ASSETS = [
  '/',
  '/teams',
  '/play',
  '/rules',
  '/compare',
  '/translate',
  '/emulator',
  '/judge',
  '/unit',
  '/offline',
  '/manifest.json',
  '/favicon.png',
  '/apple-touch-icon.png',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never serve stale bundles on localhost
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return;

  // Network-first for API and navigation; graceful offline fallback for tabletop use
  if (url.pathname.startsWith('/api/') || request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.mode === 'navigate') {
              // Allow /unit?id=... to serve cached /unit shell when offline
              if (url.pathname === '/unit' || url.pathname === '/unit/') {
                return caches
                  .match('/unit', { ignoreSearch: true })
                  .then((unitShell) => unitShell || caches.match('/offline') || caches.match('/'));
              }
              return caches.match('/offline').then((off) => off || caches.match('/'));
            }
            return new Response(JSON.stringify({ error: 'Offline' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            });
          })
        )
    );
    return;
  }

  // Stale-while-revalidate for static assets in production
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(
          () =>
            cached ||
            new Response('', {
              status: 503,
              statusText: 'Offline',
            })
        );
      return cached || fetchPromise;
    })
  );
});
