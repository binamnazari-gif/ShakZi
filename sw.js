const CACHE_NAME = 'shakzi-pwa-v84';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/shakzi_logo.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icons/dey-1819.png',
  './assets/fonts/Falsafeh-Bold.woff',
  './assets/fonts/IRANSansX-Regular.woff2',
  './assets/fonts/IRANSansX-Medium.woff2',
  './assets/fonts/IRANSansX-DemiBold.woff2',
  './assets/fonts/IRANSansX-Bold.woff2',
  './assets/fonts/IRANSansX-ExtraBold.woff2'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(STATIC_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Stale-While-Revalidate for JSON data: instant 0ms return from cache + silent background refresh
  if (url.pathname.endsWith('.json')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.match(req).then(function (cached) {
          const networkFetch = fetch(req).then(function (res) {
            if (res && res.ok) {
              cache.put(req, res.clone());
            }
            return res;
          }).catch(function () {
            return cached;
          });
          return cached || networkFetch;
        });
      })
    );
    return;
  }

  // Network-first for HTML navigation so app shell updates appear right away, with offline cache fallback
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, clone); });
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (cached) {
          return cached || caches.match('./index.html');
        });
      })
    );
    return;
  }

  // Cache-first for fonts, icons, and book illustrations (.webp)
  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, clone); });
        }
        return res;
      });
    })
  );
});
