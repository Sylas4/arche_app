const key = 'arche:android-reminder';
export const reminder = () => JSON.parse(localStorage.getItem(key) || 'null');
export const supportMessage = () => '';
function apply(settings, entries) {
  const logged = Object.keys(entries).sort().at(-1) || '';
  ArcheDevice.schedule(settings.cadence, settings.weekday, settings.time, logged);
}
export async function enableReminder(settings, getEntries) {
  if (!ArcheDevice.notificationsAllowed()) {
    await new Promise(resolve => {
      window.addEventListener('arche-permission', resolve, {once:true});
      ArcheDevice.askNotifications();
    });
    if (!ArcheDevice.notificationsAllowed()) throw new Error('Allow Arche notifications in Android settings.');
  }
  apply(settings, getEntries());
  localStorage.setItem(key,JSON.stringify({...settings,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}));
}
export async function disableReminder() {
  ArcheDevice.schedule('off',0,'00:00','');
  localStorage.removeItem(key);
}
export async function syncReminder(getEntries) {
  const settings = reminder();
  if (settings) apply(settings,getEntries());
}
