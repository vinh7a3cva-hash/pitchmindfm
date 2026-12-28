const CACHE_NAME = 'pitchmind-fm-v46-20261228';
const MAX_CACHE_ENTRIES = 90;

const CORE_ASSETS = [
  '/manifest.webmanifest',
  '/bg-stadium.webp',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
  '/icons/icon.svg',
];

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.slice(0, keys.length - maxEntries);
  await Promise.all(excess.map((req) => cache.delete(req)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        await cache.addAll(CORE_ASSETS);
      } catch {
        // Ignore individual precache failure in dev mode
      }
      try {
        const htmlRes = await fetch('/index.html', { cache: 'no-cache' });
        if (htmlRes.ok && htmlRes.type === 'basic') {
          const htmlText = await htmlRes.clone().text();
          await cache.put('/index.html', htmlRes.clone());
          await cache.put('/', htmlRes);
          const assetMatches = [...htmlText.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(
            (m) => m[1]
          );
          if (assetMatches.length > 0) {
            await cache.addAll([...new Set(assetMatches)]);
          }
        }
      } catch {
        // Offline during install
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

function isBypassPath(pathname) {
  return (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/@vite') ||
    pathname.startsWith('/@fs') ||
    pathname.startsWith('/@react-refresh') ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/node_modules/')
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Strict same-origin policy: never intercept or cache cross-origin or API requests
  if (url.origin !== self.location.origin) return;
  if (isBypassPath(url.pathname)) return;

  // Cache-first for immutable hashed bundles and static icons
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.status === 200 && fresh.type === 'basic') {
          await cache.put(request, fresh.clone());
          void trimCache(cache, MAX_CACHE_ENTRIES);
        }
        return fresh;
      })()
    );
    return;
  }

  // Network-first for HTML navigation & /data/* files
  // IMPORTANT: use request.url (string), NEVER fetch(request, init) on a navigate Request (throws TypeError in Chrome!)
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const fresh = await fetch(request.url, {
          cache: 'no-cache',
          credentials: 'same-origin',
        });
        if (fresh.status === 200 && fresh.type === 'basic') {
          await cache.put(request, fresh.clone());
          void trimCache(cache, MAX_CACHE_ENTRIES);
        }
        return fresh;
      } catch {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const fallback = await cache.match('/index.html');
          if (fallback) return fallback;
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })()
  );
});
