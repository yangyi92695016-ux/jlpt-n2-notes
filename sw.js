/* Service Worker：联网优先，断网时用缓存。只管理 n2- 开头的缓存，不影响同一域名下的其他网站。 */
const VERSION = '20261210-iuose';
const CACHE = 'n2-' + VERSION;
const SCOPE = self.registration.scope;
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'assets/css/app.css', 'assets/icons/icon.svg',
  'assets/js/core.js', 'assets/js/drill.js', 'assets/js/quiz.js', 'assets/js/views.js',
  'data/meta.js', 'data/words.js', 'data/kanji.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('n2-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : null))
      .then((r) => r || Response.error()))
  );
});
