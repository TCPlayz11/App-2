// Crew service worker: keeps the app opening fast and working offline (cached shell).
// It asks the network first for app files, so a new version shows up the next time you open Crew.
// Bump CACHE (and js/version.js) when you change any file.

const CACHE = 'crew-v2';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/app.js', './js/auth.js', './js/backend.js', './js/chats.js', './js/config.js', './js/demo.js',
  './js/friends.js', './js/fx.js', './js/images.js', './js/me.js', './js/mock-firebase.js', './js/posts.js',
  './js/sdk.js', './js/state.js', './js/themes.js', './js/ui.js', './js/util.js', './js/version.js',
  './js/vendor/firebase.js',
  './fonts/bricolage-wdth.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const net = fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  net.catch(() => {});
  try {
    return await Promise.race([net, new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 4000))]);
  } catch {
    const hit = (await cache.match(req, { ignoreSearch: true }))
      || (req.mode === 'navigate' ? await cache.match('./index.html') : undefined);
    return hit || net;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

// Only this site's own files. Firebase traffic goes straight to the network.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const still = /\/(fonts|icons)\//.test(url.pathname);
  event.respondWith(still ? cacheFirst(req) : networkFirst(req));
});
