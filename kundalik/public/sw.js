/* Oddiy service worker: ilova o'rnatilishi uchun. Hech narsa keshlanmaydi, ma'lumot doim serverdan olinadi. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { e.respondWith(fetch(e.request)); });
