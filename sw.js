// Network-first Service Worker with core PWA precache (<1.5MB) and lazy 3D stage runtime cache
const CACHE_VERSION = '__SW_VERSION__';
const CACHE_NAME = `leonida-phone-v3-${CACHE_VERSION}`;
const RUNTIME_STAGE_CACHE = `leonida-stage-v3-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.png',
  './css/tokens.css',
  './css/motion.css',
  './css/base.css',
  './css/shell.css',
  './css/apps.css',
  './js/main.js',
  './js/audio.js',
  './js/haptics.js',
  './js/storage.js',
  './js/motion.js',
  './js/icons.js',
  './js/artwork.js',
  './js/avatar.js',
  './js/charts.js',
  './js/data/companies.js',
  './js/data/events.js',
  './js/data/catalog.js',
  './js/data/ranks.js',
  './js/data/districts.js',
  './js/data/burner.js',
  './js/data/i18n.js',
  './js/engine/prng.js',
  './js/engine/money.js',
  './js/engine/market.js',
  './js/engine/economy.js',
  './js/engine/state.js',
  './js/components/shell.js',
  './js/components/bottomNav.js',
  './js/components/sheet.js',
  './js/components/overlays.js',
  './js/components/onboarding.js',
  './js/components/raceGame.js',
  './js/components/hackGame.js',
  './js/components/apps/bank.js',
  './js/components/apps/stocks.js',
  './js/components/apps/news.js',
  './js/components/apps/bazaar.js',
  './js/components/apps/assets.js',
  './js/components/apps/burner.js',
  './js/components/apps/map.js',
  './js/components/apps/darknet.js',
  './js/components/apps/heists.js',
  './js/components/apps/profile.js',
  './js/components/apps/settings.js',
];

function targetCacheForUrl(pathname) {
  return pathname.includes('/js/heist/') ? RUNTIME_STAGE_CACHE : CACHE_NAME;
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.all(PRECACHE_URLS.map((url) => cache.add(url).catch(() => null))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                (k.startsWith('leonida-phone-') || k.startsWith('leonida-stage-')) &&
                k !== CACHE_NAME &&
                k !== RUNTIME_STAGE_CACHE
            )
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/src/') ||
    url.searchParams.has('v') ||
    url.searchParams.has('t')
  ) {
    return;
  }

  const destCache = targetCacheForUrl(url.pathname);

  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const copy = resp.clone();
          caches
            .open(destCache)
            .then((cache) => cache.put(event.request, copy))
            .catch(() => {});
        }
        return resp;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          const fallback = await caches.match('./index.html');
          if (fallback) return fallback;
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
