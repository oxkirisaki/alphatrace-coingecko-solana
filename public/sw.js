self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SHOW_STATUSBAR_NOTIFICATION') {
    const title = data.title || 'AlphaTrace Radar Live — Aktif di Status Bar';
    const options = {
      body:
        data.body ||
        'Pemantauan Target Wallet Smart Money berjalan otomatis di latar belakang.',
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: data.tag || 'alphatrace-radar-statusbar',
      renotify: true,
      requireInteraction: Boolean(data.requireInteraction),
      vibrate: [200, 100, 200],
      data: data.payload || {},
    };
    event.waitUntil(self.registration.showNotification(title, options));
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const payload = event.notification.data || {};

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'RADAR_NOTIFICATION_CLICKED',
            payload,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
    })
  );
});
