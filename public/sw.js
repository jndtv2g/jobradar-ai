// Shows notifications, and a friendly page when there is no connection. Job data is private and changes often, so it is never cached.
// Change the version whenever offline.html changes.
const CACHE = 'jobradar-offline-v1';
const PAGE = '/offline.html';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new Request(PAGE, { cache: 'reload' }))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(async () => (await caches.match(PAGE)) ?? Response.error()));
});

self.addEventListener('push', event => {
  const { title, body, url, tag } = event.data.json();
  event.waitUntil(self.registration.showNotification(title, { body, tag, icon: '/icon-192.png', badge: '/badge.png', data: { url } }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil((async () => {
    // Reuse an open window. Some browsers refuse to steer one, so fall back to a new one.
    const [open] = await self.clients.matchAll({ type: 'window' });
    try { if (open) { await open.focus(); await open.navigate(url); return; } } catch { /* Open a new one instead. */ }
    await self.clients.openWindow(url);
  })());
});
