// Bump CACHE when icons or fonts change. index.html updates come through on their own.
const CACHE = 'cbr-theory-v5';
const FILES = [
  './', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png',
  './fonts/overpass-latin-400-normal.woff2', './fonts/overpass-latin-600-normal.woff2', './fonts/overpass-latin-800-normal.woff2'
];
const PAGE = new URL('./', self.location).href;
const WAIT = 3000; // on a slow connection, use the saved copy after 3 seconds

self.addEventListener('install', e => {
  self.skipWaiting();
  // cache: 'reload' skips the browser's own HTTP cache so a new version gets fresh files
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // Only the app's own files. GitHub sync calls go straight to the network and are never cached.
  if (new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // The page: try the network for the latest version, fall back to the saved copy
    const net = fetch(req).then(async r => {
      if (r.ok && !r.redirected) await (await caches.open(CACHE)).put(PAGE, r.clone());
      return r;
    });
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      const fresh = await Promise.race([net.catch(() => null), new Promise(res => setTimeout(res, WAIT, null))]);
      if (fresh && fresh.status < 500) return fresh;
      const saved = await caches.match(PAGE);
      if (saved) return saved;
      return (await net.catch(() => null)) || Response.error();
    })());
    return;
  }

  // Icons, fonts, manifest: saved copy first, network if missing
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(async r => {
      if (r.ok && !r.redirected) await (await caches.open(CACHE)).put(req, r.clone());
      return r;
    }))
  );
});
