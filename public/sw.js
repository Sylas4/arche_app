importScripts('./reminder-clock.js');
const CACHE = 'arche-shell-v16';
const FILES = ['./', './index.html', './theme.js', './app.js', './model.js', './history.js', './analytics.js', './settings.js', './transfer.js', './reminders.js', './reminder-clock.js', './styles.css', './manifest.webmanifest', ...['exercise','alcohol','flame','icon-180','icon-192','icon-512'].map(n => './assets/' + n + '.png')];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('arche-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (new URL(event.request.url).pathname.includes('/api/')) return;
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request);
    if (cached) return cached;
    try {
      return await fetch(event.request);
    } catch (error) {
      if (event.request.mode === 'navigate') return await cache.match('./index.html');
      throw error;
    }
  })());
});
self.addEventListener('push', event => {
  event.waitUntil((async () => {
    const cache = await caches.open('arche-reminder-device');
    const stored = await cache.match('./reminder-status');
    const schedule = stored && await stored.json();
    if (!schedule || !ArcheReminderClock.due(schedule, new Date())) return;
    await self.registration.showNotification('Arche', {
      body: schedule.cadence === 'weekly' ? 'Ready to log your units for this week?' : 'Ready to log your units for today?',
      icon: './assets/icon-192.png', tag: 'arche-log-reminder'
    });
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL('./#dashboard', self.registration.scope).href;
    for (const client of await self.clients.matchAll({ type:'window' })) {
      if (client.url.startsWith(self.registration.scope)) { await client.navigate(url); return client.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});
