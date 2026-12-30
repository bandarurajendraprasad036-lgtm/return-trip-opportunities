// Dedicated messaging worker; does not cache or replace the offline app shell.
const DEFAULT_PATH = '/dashboard?view=notifications';
// Only same-site paths we know are opened; anything else falls back to the notifications list.
const safePath = path => (typeof path === 'string' && (/^\/track\/[0-9a-f-]{36}$/i.test(path) || /^\/admin\?chat=[0-9a-f-]{36}$/i.test(path) || path === '/?orgchat=1') ? path : DEFAULT_PATH);

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL(safePath(event.notification.data && event.notification.data.path), self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = windows.find(item => new URL(item.url).origin === self.location.origin);
    if (client) { await client.navigate(url); await client.focus(); }
    else await self.clients.openWindow(url);
  })());
});
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');
firebase.initializeApp(Object.fromEntries(new URL(self.location).searchParams));
firebase.messaging().onBackgroundMessage(payload => {
  const data = payload.data || {};
  return self.registration.showNotification('గాయత్రి వన్ · Gayatri One', {
    body: data.body || 'గాయత్రి వన్‌లో కొత్త నోటిఫికేషన్ ఉంది', icon: '/icon-192.png',
    tag: data.id || 'gayatri-alert', renotify: true, requireInteraction: true, vibrate: data.silent === 'true' ? [] : [400, 150, 400, 150, 400], silent: data.silent === 'true', data: { path: safePath(data.path) },
  });
});
