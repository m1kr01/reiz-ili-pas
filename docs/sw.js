// Всё приложение хранится в телефоне. При выпуске новой версии поменять V.
const V = 'rp-3.3.0';
const FILES = ['./', 'index.html', 'app.js', 'style.css', 'engine.js', 'coach.js', 'study.js', 'worker.js', 'data.json', 'eq.bin', 'manifest.webmanifest', 'skin-graf.css', 'skin-dial.css', 'fonts/jost-cyrillic.woff2', 'fonts/jost-latin.woff2', 'fonts/onest-cyrillic.woff2', 'fonts/onest-latin.woff2', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('rp-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))) });
