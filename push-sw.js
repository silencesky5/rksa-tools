// POB 台服版 網頁版：市集上架提醒的背景程式（Service Worker）。網頁關掉也能收推播、跳 Chrome 通知。
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'POB 台服版', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'POB 台服版：市集上架', {
    body: d.body || '',
    icon: d.icon || undefined,
    tag: d.tag || undefined,
    renotify: !!d.tag,
    requireInteraction: false, // KAI：約 5 秒後自動收進通知中心
    data: { url: d.url || null },
  }));
});

// 點通知：開台服市集的搜尋結果
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data && e.notification.data.url;
  if (url && /^https:\/\/pathofexile\.tw\//.test(url)) e.waitUntil(self.clients.openWindow(url));
});
