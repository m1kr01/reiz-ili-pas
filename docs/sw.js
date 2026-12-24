// Всё приложение хранится в телефоне. При выпуске новой версии поменять V.
const V = 'rp-2.0.0';
const FILES = ['./', 'index.html', 'app.js', 'engine.js', 'worker.js', 'data.json', 'eq.bin', 'manifest.webmanifest', 'fonts/IBMPlexSans-400.woff2', 'fonts/IBMPlexSans-600.woff2', 'fonts/IBMPlexMono-600.woff2', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('rp-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))) });
