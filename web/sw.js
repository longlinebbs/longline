// Shows notices while the board is closed. It does nothing else: pages still come straight from the board.
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch { /* shown without words */ } e.waitUntil(registration.showNotification(String(d.title || 'Something new on the board'), { body: String(d.body || ''), tag: String(d.tag || 'board'), icon: '/icon-192.png', badge: '/badge.png', data: String(d.url || '/') })); });
addEventListener('notificationclick', e => {
  e.notification.close(); const to = new URL(e.notification.data || '/', location.origin); if (to.origin !== location.origin) return;
  e.waitUntil((async () => { const open = await clients.matchAll({ type: 'window', includeUncontrolled: true }), w = open.find(c => c.visibilityState === 'visible') || open[0]; if (w) { w.postMessage({ go: to.hash }); try { return await w.focus(); } catch { /* open a new one */ } } return clients.openWindow(to.href); })());
});
// Browsers change the address now and then. The board hears of the new one when the member next opens it.
