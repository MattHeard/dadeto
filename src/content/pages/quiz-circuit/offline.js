const cacheName = 'quiz-circuit-v1';
const { scope: base } = self.registration;
const assets = [
  './',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'photos/sources.txt',
  ...Array.from({ length: 36 }, (_, n) => 'photos/' + n + '.webp'),
].map(path => new URL(path, base).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});
self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('quiz-circuit-') && name !== cacheName)
          await caches.delete(name);
      }
      await self.clients.claim();
    })()
  );
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(base)) return;
  const url = new URL(request.url.split('?')[0]);
  const page = url.href === base || url.href === base + 'index.html';
  if (!page && !assets.includes(url.href)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const key = page ? base : url.href;
      const cached = await cache.match(key);
      if (!page && cached) return cached;
      try {
        const response = await fetch(request);
        if (!response.ok && cached) return cached;
        if (response.ok && !response.redirected)
          await cache.put(key, response.clone()).catch(() => {});
        return response;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })()
  );
});
