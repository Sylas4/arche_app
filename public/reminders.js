const key = 'arche:reminder:v1';
const cacheName = 'arche-reminder-device';
const cacheKey = './reminder-status';
export const reminder = () => JSON.parse(localStorage.getItem(key) || 'null');
const withReminderLock = fn => navigator.locks ? navigator.locks.request('arche:device-reminder', fn) : fn();
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const latest = entries => Object.keys(entries).reduce((a,b) => a > b ? a : b, '');
async function api(method, data) {
  const r = await fetch('./api/reminders', { method, headers: { 'Content-Type':'application/json' }, body: JSON.stringify(data) });
  if (!r.ok) throw new Error('The reminder server could not save this change. Try again online.');
}
async function mirror(value) {
  const cache = await caches.open(cacheName);
  await cache.put(cacheKey, new Response(JSON.stringify(value)));
}
export function supportMessage() {
  if (!window.isSecureContext || !('PushManager' in window) || !('Notification' in window) || !('serviceWorker' in navigator)) return 'Open the HTTPS app in a push-capable browser. On iPhone, add Arche to the Home Screen and open it there.';
  if (Notification.permission === 'denied') return 'Allow notifications in your device settings to enable reminders.';
  return '';
}
export async function enableReminder(settings, getEntries) {
  const unavailable = supportMessage();
  if (unavailable) throw new Error(unavailable);
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notification permission is required to enable reminders.');
  return withReminderLock(() => saveReminder(settings, getEntries));
}
async function saveReminder(settings, getEntries) {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.active) throw new Error('Offline setup is still starting. Reopen Arche and try again.');
  const response = await fetch('./api/reminders/key');
  if (!response.ok) throw new Error('Connect to the Arche reminder server to enable notifications.');
  const { key: publicKey } = await response.json();
  const bytes = Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
  const existing = await registration.pushManager.getSubscription();
  const sub = existing || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  const old = reminder();
  const next = { ...settings, endpoint: sub.endpoint, token: old?.token || crypto.randomUUID(), zone:zone(), lastLogged:latest(getEntries()) };
  try {
    await api('PUT',next);
    await mirror(next);
    localStorage.setItem(key,JSON.stringify(next));
  } catch (e) {
    if (!old) {
      await api('DELETE',{ token:next.token }).catch(() => {});
      await mirror(null).catch(() => {});
    } else {
      await api('PUT',old).catch(() => {});
      await mirror(old).catch(() => {});
    }
    if (!existing) await sub.unsubscribe().catch(() => {});
    throw e;
  }
}
export function disableReminder() { return withReminderLock(removeReminder); }
async function removeReminder() {
  const old = reminder();
  if (!old) return;
  await api('DELETE',{ token:old.token });
  await mirror(null);
  localStorage.removeItem(key);
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  await sub?.unsubscribe().catch(() => {});
}
let syncQueue = Promise.resolve();
export function syncReminder(getEntries, force = false) {
  syncQueue = syncQueue.catch(() => {}).then(() => withReminderLock(async () => {
    const old = reminder();
    if (!old) return;
    const next = { ...old, lastLogged:latest(getEntries()), zone:zone() };
    if (!force && next.lastLogged === old.lastLogged && next.zone === old.zone && !old.pending) return;
    next.pending = true;
    localStorage.setItem(key, JSON.stringify(next));
    await mirror(next);
    if (next.lastLogged !== old.lastLogged) {
      const reg = await navigator.serviceWorker.getRegistration();
      const shown = await reg?.getNotifications({ tag:'arche-log-reminder' });
      for (const n of shown || []) n.close();
    }
    await api('PUT',next);
    if (localStorage.getItem(key) === JSON.stringify(next)) {
      delete next.pending;
      localStorage.setItem(key, JSON.stringify(next));
    }
  }));
  return syncQueue;
}
