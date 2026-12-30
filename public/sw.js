const CACHE_NAME = 'kevord-static-v1';
const RUNTIME_CACHE_NAME = 'kevord-runtime-v1';

const IMMUTABLE_EXT_RE = /\.(js|css|woff2?|ttf|otf)$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|svg|ico|gif)$/i;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== RUNTIME_CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never cache API calls, OAuth callbacks, SSE streams, or HTML document navigations
  if (
    req.mode === 'navigate' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/')
  ) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isFontHost =
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    url.hostname === 'tetunori.github.io';

  if (isSameOrigin && url.pathname.startsWith('/assets/') && IMMUTABLE_EXT_RE.test(url.pathname)) {
    // Cache-first for hashed JS/CSS/font bundles
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  if (isFontHost || (isSameOrigin && IMAGE_EXT_RE.test(url.pathname))) {
    // Stale-while-revalidate for images and external font assets
    event.respondWith(
      caches.open(RUNTIME_CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const networkPromise = fetch(req)
            .then((res) => {
              if (res.ok || res.type === 'opaque') {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
  }
});
