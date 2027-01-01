const CACHE_NAME = 'shakzi-pwa-v89';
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

const CACHED_CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(
        STATIC_ASSETS.map(function (assetUrl) {
          return cache.add(assetUrl).catch(function () {});
        })
      );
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

  // Cache-first with background refresh for trusted UI CDNs (Tailwind & Fonts) so slow/stalled VPN never freezes splash screen
  if (url.origin !== self.location.origin) {
    if (CACHED_CDN_HOSTS.indexOf(url.hostname) !== -1) {
      event.respondWith(
        caches.open(CACHE_NAME).then(function (cache) {
          return cache.match(req).then(function (cached) {
            const netFetch = fetch(req).then(function (res) {
              if (res && (res.ok || res.type === 'opaque')) {
                cache.put(req, res.clone());
              }
              return res;
            }).catch(function () {
              return cached;
            });
            return cached || netFetch;
          });
        })
      );
    }
    return;
  }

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

  // Fast network-with-timeout (1.8s) for HTML navigation: fresh updates when fast, instant cache fallback when VPN/network stalls
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.match(req).then(function (exactCached) {
          return exactCached || cache.match('./index.html');
        }).then(function (cached) {
          const networkPromise = fetch(req).then(function (res) {
            if (res && res.ok) {
              cache.put(req, res.clone());
              cache.put('./index.html', res.clone());
            }
            return res;
          }).catch(function () {
            return cached;
          });

          if (!cached) return networkPromise;

          const timeoutPromise = new Promise(function (resolve) {
            setTimeout(function () { resolve(cached); }, 1800);
          });

          return Promise.race([networkPromise, timeoutPromise]);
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
