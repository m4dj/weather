const CACHE_PREFIX = 'weather-m4dj-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v18`;
const SCOPE_PATH = new URL('./', self.location.href).pathname;
const SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './js/api.js',
  './js/grid.js',
  './js/i18n.js',
  './js/layers.js',
  './js/ui.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/pwa-192x192.png',
  './icons/pwa-512x512.png',
];

function isValidCacheResponse(urlStr, destination, response) {
  if (!response || !response.ok) return false;
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (
    (destination === 'style' || urlStr.endsWith('.css')) &&
    !contentType.includes('text/css')
  ) {
    return false;
  }
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          SHELL_ASSETS.map((asset) => {
            const headers = asset.endsWith('.css')
              ? { Accept: 'text/css,*/*;q=0.1' }
              : undefined;
            return fetch(new Request(asset, { cache: 'no-cache', headers }))
              .then((res) =>
                isValidCacheResponse(asset, '', res)
                  ? cache.put(asset, res)
                  : undefined
              )
              .catch(() => {});
          })
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') {
    return;
  }

  const url = new URL(request.url);
  // Always fetch live API weather & map tiles from network
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_PATH)) return;
  // Never intercept dev-server internal modules
  if (
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@fs') ||
    url.pathname.startsWith('/node_modules')
  ) {
    return;
  }

  const networkRequest =
    request.mode === 'navigate'
      ? new Request(request.url, {
          cache: 'no-cache',
          credentials: 'same-origin',
          headers: request.headers,
        })
      : new Request(request, { cache: 'no-cache' });

  // Network-first with revalidation so mobile browsers never serve stale HTTP-cached versions
  event.respondWith(
    fetch(networkRequest)
      .then((response) => {
        if (isValidCacheResponse(url.pathname, request.destination, response)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.open(CACHE_NAME).then((cache) =>
          cache.match(request).then((cached) => {
            if (cached) return cached;
            if (request.mode === 'navigate') return cache.match('./index.html');
            return undefined;
          })
        )
      )
  );
});
