// Offline-first Service Worker for Leonida Phone (100% relative paths for GitHub Pages)
const CACHE_VERSION = '__SW_VERSION__';
const CACHE_NAME = `leonida-phone-${CACHE_VERSION}`;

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
  './js/components/apps/profile.js',
  './js/components/apps/settings.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('leonida-phone-') && k !== CACHE_NAME)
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

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (!resp || resp.status !== 200 || resp.type !== 'basic') return resp;
        const copy = resp.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return resp;
      });
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
