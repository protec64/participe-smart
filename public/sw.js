// Service worker do painel /admin: instalabilidade (PWA) + notificações de comprovativos.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Pass-through: mantém o service worker instalável sem guardar páginas em cache.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = { title: 'Novo comprovativo', body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'Novo comprovativo';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || '',
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag: payload.tag,
      data: { url: payload.url || '/admin?tab=orders' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = data.url || '/admin?tab=orders';
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        if (client.url.includes('/admin')) {
          client.focus();
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
