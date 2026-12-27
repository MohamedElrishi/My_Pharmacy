/* Smart Pharmacy PWA Service Worker — Cache-First with safe versioned updates */
'use strict';

const CACHE_NAME = 'smart-pharmacy-pwa-v3.1.0';
const CORE_ASSETS = [
  './pharmacy_app.html',
  './manifest.json',
  './icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(CORE_ASSETS).catch(() => {
        // Ignore optional missing assets during partial installs
      });
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('smart-pharmacy-pwa-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Only cache same-origin files plus the allowlisted static Tailwind script if fetched
  const isSameOrigin = url.origin === self.location.origin;
  const isStaticTailwind = url.href === 'https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js';

  if (!isSameOrigin && !isStaticTailwind) return;

  // Navigation requests: serve cached app shell offline, refresh in background when online
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./pharmacy_app.html').then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('./pharmacy_app.html', copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // Cache-First for core & static assets
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) {
        // Stale-while-revalidate quietly for same-origin updates
        if (isSameOrigin) {
          fetch(req)
            .then((res) => {
              if (res && res.status === 200) {
                caches.open(CACHE_NAME).then((cache) => cache.put(req, res.clone()));
              }
            })
            .catch(() => {});
        }
        return cached;
      }

      return fetch(req).then((res) => {
        if (res && (res.status === 200 || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
