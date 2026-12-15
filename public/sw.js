// Gayatri One service worker: makes the site installable and shows offline.html when the network is down.
// Only the main public pages are cached (network first); sign-in, API and data requests always go to the network.
const VERSION = 'gayatri-v2';
const SHELL = ['/offline.html', '/icon-192.png', '/icon-512.png'];
const PAGES = ['/', '/auth', '/feed'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  // Removes this worker's older caches and the earlier Workbox caches.
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== VERSION).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    if (!PAGES.includes(url.pathname)) {
      event.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
      return;
    }
    event.respondWith(fetch(request)
      .then(response => {
        if (response.ok) { const copy = response.clone(); caches.open(VERSION).then(cache => cache.put(request, copy)); }
        return response;
      })
      .catch(() => caches.match(request).then(cached => cached || caches.match('/offline.html'))));
    return;
  }

  // Built files have content hashes in their names, so a cached copy never goes stale.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) { const copy = response.clone(); caches.open(VERSION).then(cache => cache.put(request, copy)); }
      return response;
    })));
  }
});
