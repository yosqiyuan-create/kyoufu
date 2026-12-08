/* 恐怖の町 サービスワーカー（オフラインで遊べるようにする） */
const CACHE = 'kyoufu-1.4.0';
const ASSETS = ['./', './index.html', './style.css', './manifest.json', './js/art.js', './js/audio.js', './js/sys.js', './js/app.js',
  './data/config.json', './data/locations.json', './data/items.json', './data/enemies.json', './data/events.json', './data/endings.json',
  './images/events/r_wallet.webp', './images/locations/home.webp', './images/locations/hospital.webp', './images/locations/shrine.webp', './images/locations/shotengai.webp', './images/locations/school.webp', './images/locations/station.webp', './images/locations/danchi.webp', './images/locations/library.webp', './images/locations/forest.webp', './images/locations/dam.webp', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; })));
});
