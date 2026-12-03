// Shift Desk service worker: shows phone notifications. It does not cache data.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (e) {
  var m = {}; try { m = e.data ? e.data.json() : {}; } catch (x) { m = { title: 'Shift Desk', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Shift Desk', { body: m.body || '', tag: m.tag || undefined, icon: 'assets/apple-touch-icon.png', badge: 'assets/logo-square-256.png', data: { url: m.url || '' } }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = self.registration.scope + (e.notification.data && e.notification.data.url ? e.notification.data.url : '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if (list[i].url.indexOf(self.registration.scope) === 0) { list[i].navigate(target); return list[i].focus(); } }
    return self.clients.openWindow(target);
  }));
});
