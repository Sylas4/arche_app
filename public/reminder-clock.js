// Shared by the scheduler and the service worker for a final check on delivery.
(() => {
  const formatters = new Map();
  function localClock(now, zone) {
    if (!formatters.has(zone)) {
      formatters.set(zone, new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
    }
    const p = Object.fromEntries(formatters.get(zone).formatToParts(now).map(part => [part.type, part.value]));
    const date = p.year + '-' + p.month + '-' + p.day;
    const utc = new Date(date + 'T12:00:00Z');
    const weekday = (utc.getUTCDay() + 6) % 7;
    utc.setUTCDate(utc.getUTCDate() - weekday);
    return { date, time: p.hour + ':' + p.minute, weekday, monday: utc.toISOString().slice(0, 10) };
  }
  function due(schedule, now) {
    const clock = localClock(now, schedule.zone);
    const weekly = schedule.cadence === 'weekly';
    return clock.time >= schedule.time && (!weekly || clock.weekday === schedule.weekday)
      && (!schedule.lastLogged || schedule.lastLogged < (weekly ? clock.monday : clock.date))
      && schedule.lastSent !== clock.date;
  }
  globalThis.ArcheReminderClock = { localClock, due };
})();
