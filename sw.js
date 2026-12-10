const CACHE = 'jvl-v7';
const CORE = ['/', '/manifest.json', '/icon-192-3.png', '/icon-512-3.png'];
const CDN = ['cdn.tailwindcss.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(CORE.map(u => c.add(u)))));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const withTimeout = (p, ms) => new Promise((ok, ko) => {
  const t = setTimeout(() => ko(new Error('timeout')), ms);
  p.then(r => { clearTimeout(t); ok(r); }, err => { clearTimeout(t); ko(err); });
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Bibliothèques CDN (Tailwind, Font Awesome, Supabase JS) : cache d'abord, mise à jour en arrière-plan
  if (CDN.includes(url.hostname)) {
    e.respondWith(caches.open(CACHE).then(async cache => {
      const hit = await cache.match(req);
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  // Autres sites (Supabase, images) : on ne touche à rien
  if (url.origin !== location.origin) return;

  // Fichiers du site : réseau d'abord (4 s max), sinon cache
  e.respondWith((async () => {
    const net = fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    });
    net.catch(() => {});
    try { return await withTimeout(net, 4000); }
    catch (_) {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (req.mode === 'navigate') { const home = await caches.match('/'); if (home) return home; }
      try { return await net; } catch (__) { return Response.error(); }
    }
  })());
});
