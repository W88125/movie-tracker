// Lets the app open from the home screen and show the last version without a connection.
// Always asks the network first, so updates arrive straight away; the copy is only a fallback.
// Your marks (Supabase) and the posters (TMDB) are never stored here.
const CACHE = 'movies-v11';
const SHELL = ['./', 'index.html', 'style.css', 'config.js', 'js/app.js', 'js/backend.js', 'js/install.js', 'js/i18n.js', 'data/movies.json', 'data/series.json', 'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
