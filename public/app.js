import { dayKey, asDate, addDays, monday, monthStart, formatDate, dateRange, sampleGoals, sampleEntries, sumEntries, streak, trendBuckets, directions } from './model.js';
import { historyView } from './analytics.js';
import { backupData, parseBackup, exportCsv, downloadFile, validColor } from './transfer.js';
import { settingsView, updateReminderForm } from './settings.js';
import { enableReminder, disableReminder, syncReminder } from './reminders.js';
import { readHistoryCsv } from './history.js';

const $ = selector => document.querySelector(selector);
const dialog = $('#dialog');
const profileKey = 'arche:profile:v1';
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icons = {
  settings: '<path d="M3 6h7m5 0h6M3 12h2m5 0h11M3 18h11m5 0h2"/><circle cx="12" cy="6" r="2"/><circle cx="7" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
  moon: '<path d="M20.5 14A8.6 8.6 0 0 1 10 3.5 8.7 8.7 0 1 0 20.5 14Z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v5m10-5v5M3 11h18m-14 4h2m3 0h2"/>',
  trend: '<path d="M3 4v16h18M6 15l4-5 4 3 6-8"/>',
  user: '<circle cx="12" cy="8" r="3.3"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  left: '<path d="m14 6-6 6 6 6"/>', right: '<path d="m9 6 6 6-6 6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>', close: '<path d="m6 6 12 12M6 18 18 6"/>',
  up: '<path d="M4 17 10 11l4 4 6-9m-6 0h6v6"/>',
  down: '<path d="m4 7 6 6 4-4 6 9m-6 0h6v-6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  expand: '<path d="M7 17 18 6M8 6h10v10"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  install: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  save: '<path d="m4 12 5 5 11-11"/>'
};
function icon(name, size = 18) {
  return '<svg aria-hidden="true" focusable="false" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
}

let today = dayKey();
let shownMonth = monthStart(today);
let selectedDay = today;
const historyFilter = { interval:'week' };
let period = 'day';
let profile, entries, storageFailed = false;
let logRevision = '';
let installPrompt, toastTimer, dialogOpener;
let currentPage = validPage();

function validPage() {
  const name = location.hash.slice(1);
  return ['dashboard', 'calendar', 'trends', 'settings'].includes(name) ? name : 'dashboard';
}
function demoProfile() {
  return { id: 'demo', name: 'Demo profile', goals: structuredClone(sampleGoals) };
}
function historyKey() { return 'arche:history:v1:' + profile.id; }
function entryPrefix() { return 'arche:entry:v1:' + profile.id + (logRevision ? '@' + logRevision : '') + ':'; }

function load() {
  profile = demoProfile();
  storageFailed = false;
  try {
    const saved = JSON.parse(localStorage.getItem(profileKey));
    if (saved?.id && saved?.goals?.up && saved?.goals?.down) profile = saved;
    const history = JSON.parse(localStorage.getItem(historyKey()));
    logRevision = history?.revision ?? '';
    entries = history?.entries ?? (profile.id === 'demo' ? sampleEntries(today) : {});
    const prefix = entryPrefix();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const value = JSON.parse(localStorage.getItem(key));
      if (directions.every(dir => Number.isInteger(value?.[dir]) && value[dir] >= 0)) entries[key.slice(prefix.length)] = value;
    }
  } catch {
    entries ??= {};
    storageFailed = true;
  }
}
function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    notify('Unable to save on this device. Check browser storage and try again.');
    return false;
  }
}
function notify(text) {
  const toast = $('#toast');
  toast.textContent = text;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4200);
}
function header() {
  const links = [['dashboard','grid','Dashboard'],['trends','trend','Trends'],['settings','settings','Settings']].map(([page, symbol, label]) =>
    '<a href="#' + page + '" class="nav-link ' + (currentPage === page ? 'active' : '') + '"' + (currentPage === page ? ' aria-current="page"' : '') + '>' + icon(symbol,17) + '<span>' + label + '</span></a>').join('');
  return `<div class="topbar">
    <a class="brand" href="#dashboard" aria-label="Arche dashboard"><img src="./assets/icon-192.png" width="36" height="36" alt=""><span>Arche</span></a>
    <nav aria-label="Main navigation">${links}</nav>
    <div class="header-tools">
      <button type="button" class="theme-toggle" data-theme-toggle>
        <span class="theme-moon" title="Switch to dark theme">${icon('moon', 18)}<span class="sr-only">Switch to dark theme</span></span>
        <span class="theme-sun" title="Switch to light theme">${icon('sun', 18)}<span class="sr-only">Switch to light theme</span></span>
      </button>
      <div class="profile-wrap">
        <button class="profile-btn" data-action="profile-menu" aria-expanded="false" aria-controls="profile-menu">
          <span class="avatar">${icon('user',16)}</span><span class="profile-name">${esc(profile.name)}</span>${icon('chevron',13)}
        </button>
        <div class="menu" id="profile-menu" hidden>
          <button data-action="setup">${icon('target')}${profile.id === 'demo' ? 'Set up my goals' : 'Profile & goals'}</button>
          ${profile.id !== 'demo' ? '<button data-action="import">' + icon('calendar') + 'Import history</button>' : ''}
          ${window.ArcheDevice ? '' : `<button data-action="install">${icon('install')}Install Arche</button>`}
        </div>
      </div>
    </div>
  </div>`;
}
function legend() {
  return '<div class="legend">' + directions.map(dir => '<span><i class="swatch ' + dir + '"></i>' + esc(profile.goals[dir].name) + '</span>').join('') + '</div>';
}
function goalCard(dir) {
  const goal = profile.goals[dir];
  const name = esc(goal.name);
  const title = dir === 'up' ? 'Increase' : 'Decrease';
  const picture = dir === 'up' && /exercise|running|walk|sport|physical|fitness|workout/i.test(goal.name) ? 'exercise' : dir === 'down' && /alcohol|drink|beer|soda/i.test(goal.name) ? 'alcohol' : null;
  const art = picture ? '<img class="goal-art ' + dir + '" alt="" src="./assets/' + picture + '.png">' : '<div class="direction-art" aria-hidden="true">' + icon(dir,76) + '</div>';
  return `
    <article class="goal-card ${dir}">
      <div class="goal-top">
        <div class="goal-identity">
          <span class="direction-tag">${icon(dir, 14)}${title}</span>
          <h2>${name}</h2>
          <p id="unit-${dir}" title="1 unit = ${esc(goal.unit)}">1 unit = ${esc(goal.unit)}</p>
        </div>
        <div class="art-area">${art}</div>
      </div>
      <button type="button" class="goal-add" data-quick="1" data-dir="${dir}"
        aria-label="Add one ${name} unit today" aria-describedby="unit-${dir} today-${dir}"></button>
      <div class="goal-daily">
        <span class="daily-count" id="today-${dir}" role="status" aria-atomic="true"><strong></strong> today</span>
        <button type="button" class="goal-minus" data-quick="-1" data-dir="${dir}" hidden
          aria-label="Subtract one ${name} unit today" aria-describedby="today-${dir}">${icon('minus', 20)}</button>
      </div>
      <div class="goal-meter">
        <div class="meter-meta">
          <div><strong></strong> <span>/ ${goal.target} units</span></div>
          <span class="limit-label"></span>
        </div>
        <div class="meter" role="img"><div></div></div>
      </div>
    </article>`;
}

function refreshDashboard() {
  const totals = sumEntries(entries, monday(today), today);
  for (const dir of directions) {
    const card = $('.goal-card.' + dir);
    const count = entries[today]?.[dir] ?? 0;
    const total = totals[dir];
    const target = profile.goals[dir].target;
    const limit = dir === 'up' ? 'Weekly target' : 'Weekly limit';
    let progress = 'below';
    let status = limit;
    if (total === target) {
      progress = 'reached';
      status = dir === 'up' ? 'Weekly target reached' : 'At weekly limit';
    } else if (total > target) {
      progress = 'exceeded';
      status = `${total - target} over weekly ${dir === 'up' ? 'target' : 'limit'}`;
    }

    card.dataset.progress = progress;
    card.querySelector('.daily-count strong').textContent = count;
    card.querySelector('.goal-add').disabled = count >= 9999;
    card.querySelector('.goal-minus').hidden = count === 0;
    card.querySelector('.meter-meta strong').textContent = total;
    card.querySelector('.limit-label').textContent = status;
    card.querySelector('.meter').setAttribute('aria-label', `${limit} ${target} units, ${total} logged`);
    const percentage = target ? Math.min(100, total / target * 100) : (total ? 100 : 0);
    card.querySelector('.meter div').style.width = percentage + '%';
  }
  $('.dashboard-grid').innerHTML = calendarPanel() + '<div class="right-stack">' + trendPanel() + streakPanel() + '</div>';
}
function monthDays() {
  const start = monday(shownMonth);
  const last = addDays(monthStart(shownMonth,1),-1);
  const dates = [];
  for (let key = start; key <= addDays(monday(last),6); key = addDays(key,1)) dates.push(key);
  return dates;
}
function calendarPanel(full = false) {
  const title = formatDate(shownMonth, { month: 'long', year: 'numeric' });
  const cells = monthDays().map(key => {
    const entry = entries[key], out = key.slice(0,7) !== shownMonth.slice(0,7);
    let balance = '', numbers = '';
    if (entry && !out) {
      balance = entry.up > entry.down ? 'up' : 'down';
      if (entry.up === 0 && entry.down === 0) balance = 'zero';
      numbers = '<span class="counts"><span class="mini up">' + entry.up + '</span><span class="mini down">' + entry.down + '</span></span>';
    }
    const aria = formatDate(key, { month: 'long', day: 'numeric', year: 'numeric' }) + (entry ? ', ' + profile.goals.up.name + ' ' + entry.up + ', ' + profile.goals.down.name + ' ' + entry.down : ', no entry');
    return '<button class="day-cell' + (out ? ' outside' : '') + (key === today ? ' today' : '') + (full && selectedDay === key ? ' selected' : '') + '" data-balance="' + balance + '" data-date="' + key + '" aria-label="' + esc(aria) + '" ' + (key > today || out ? 'disabled' : '') + '><span class="day-number">' + asDate(key).getDate() + '</span>' + numbers + '</button>';
  }).join('');
  return '<section class="panel calendar-panel"><div class="panel-heading cal-heading"><h2>' + icon('calendar',20) + (full ? 'Month view' : 'Activity calendar') + '</h2><div class="month-nav"><button data-action="prev-month" aria-label="Previous month">' + icon('left',14) + '</button><span aria-live="polite">' + title + '</span><button data-action="next-month" aria-label="Next month" ' + (shownMonth >= monthStart(today) ? 'disabled' : '') + '>' + icon('right',14) + '</button></div></div><div class="calendar-body"><div class="day-head">' + ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => '<span>' + d + '</span>').join('') + '</div><div class="calendar-grid">' + cells + '</div></div><div class="calendar-foot">' + legend() + '<span class="today-key"><i></i>Today</span></div></section>';
}
function plot(buckets, full) {
  const w = Math.min(full ? 860 : 424, Math.max(254, document.documentElement.clientWidth - 80));
  const h = full ? 230 : 138;
  const left = 25, right = w - 13, top = 11, bottom = h - 25;
  const unitMax = Math.max(3, ...buckets.flatMap(b => [b.up,b.down]));
  const step = Math.max(1,Math.ceil(unitMax/3));
  const y = value => bottom - value/(step*3)*(bottom-top);
  const x = index => left + index/(buckets.length-1)*(right-left);
  let lines = '';
  for (let i = 0; i <= 3; i++) {
    lines += '<line class="grid-line" x1="' + left + '" x2="' + right + '" y1="' + y(i*step) + '" y2="' + y(i*step) + '"/><text x="' + (left-10) + '" y="' + (y(i*step)+4) + '" text-anchor="end">' + i*step + '</text>';
  }
  for (const dir of directions) {
    let path = '', next = 'M', markers = '';
    buckets.forEach((b,i) => {
      if (!b.days) { next = 'M'; return; }
      const xx = x(i), yy = y(b[dir]);
      path += next + xx + ' ' + yy + ' ';
      next = 'L';
      const label = esc(b.label + ', ' + profile.goals[dir].name + ': ' + b[dir]);
      markers += dir === 'up' ? '<circle class="point up" cx="' + xx + '" cy="' + yy + '" r="3.5"><title>' + label + '</title></circle>' : '<rect class="point down" x="' + (xx-3) + '" y="' + (yy-3) + '" width="6" height="6"><title>' + label + '</title></rect>';
    });
    lines += '<path class="series ' + dir + '" d="' + path + '"/>' + markers;
  }
  buckets.forEach((b,i) => {lines += '<text x="' + x(i) + '" y="' + (h-3) + '" text-anchor="middle">' + b.label + '</text>';});
  return '<svg class="trend-plot" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Units for both goals across ' + buckets.length + ' ' + period + 's"><title>Units across time</title>' + lines + '</svg>';
}
function trendPanel(full = false) {
  const buckets = trendBuckets(entries,period,today);
  const tracking = buckets.some(b => b.days > 0);
  return '<section class="panel trend-panel' + (full ? ' full-trend' : '') + '"><div class="panel-heading"><h2>' + icon('trend',20) + 'Unit trends</h2>' + (!full ? '<a class="expand" href="#trends" aria-label="Open full trends view">' + icon('expand',16) + '</a>' : '') + '</div><div class="chart-toolbar"><div class="segmented" aria-label="Trend interval">' + ['day','week','month'].map(p => '<button data-period="' + p + '" aria-pressed="' + (p === period) + '" class="' + (p === period ? 'active' : '') + '">' + p + '</button>').join('') + '</div><span class="axis-label">Units</span></div><div class="plot-wrap">' + plot(buckets,full) + (!tracking ? '<span class="empty-plot">Log units to see your trends</span>' : '') + '</div>' + legend() + '</section>';
}
function streakPanel() {
  const n = streak(entries,today);
  const dates = Array.from({length:7},(_,i) => addDays(monday(today),i));
  return '<section class="streak-panel"><div class="streak-info"><img src="./assets/flame.png" alt=""><div><h2>Logging streak</h2><strong>' + n + ' ' + (n === 1 ? 'day' : 'days') + '</strong></div></div><div class="streak-strip">' + dates.map(key => '<div title="' + formatDate(key,{weekday:'long',month:'short',day:'numeric'}) + (entries[key] ? ', logged' : ', no entry') + '"><span class="stamp' + (entries[key] ? ' done' : '') + '">' + (entries[key] ? icon('check',13) : '<span>·</span>') + '</span><small>' + formatDate(key,{weekday:'narrow'}) + '</small></div>').join('') + '</div></section>';
}
function dayDetail() {
  const entry = entries[selectedDay];
  return '<section class="panel detail-panel"><h2>' + formatDate(selectedDay,{weekday:'long',month:'short',day:'numeric'}) + '</h2>' + (!entry ? '<p>No entry for this day yet.</p>' : '') + directions.map(dir => '<div class="detail-row"><span><i class="swatch ' + dir + '"></i>' + esc(profile.goals[dir].name) + '</span><b>' + (entry ? entry[dir] : '—') + ' units</b></div>').join('') + '<button class="button" data-action="edit-selected">' + icon(entry ? 'calendar' : 'plus',16) + (entry ? 'Edit entry' : 'Log units') + '</button></section>';
}
function breakdown() {
  const buckets = trendBuckets(entries,period,today);
  return '<section class="panel breakdown"><h2>Period totals</h2><div class="table-wrap"><table><thead><tr><th>Period</th>' + directions.map(dir => '<th><i class="swatch ' + dir + '"></i>' + esc(profile.goals[dir].name) + '</th>').join('') + '<th>Days logged</th></tr></thead><tbody>' + buckets.slice().reverse().map(b => '<tr><td>' + (b.from === b.to ? formatDate(b.from,{month:'short',day:'numeric'}) : dateRange(b.from,b.to)) + '</td><td>' + (b.days ? b.up : '—') + '</td><td>' + (b.days ? b.down : '—') + '</td><td>' + b.days + '</td></tr>').join('') + '</tbody></table></div></section>';
}
function showWeek() {
  const select = $('#inspect-week');
  const data = select.selectedOptions[0].dataset;
  const x = 100 * (Number(select.value) + .5) / select.length;
  document.querySelectorAll('.selected-guide').forEach(path => path.setAttribute('d', 'M' + x + ' 0V100'));
  $('#week-reading').textContent = Number(data.days) ? directions.map(dir => profile.goals[dir].name + ' ' + data[dir]).join(' · ') : 'No entries';
}
function monthJump() {
  return `<form class="month-jump"><label>Jump to month<input type="month" name="month" required min="1000-01" max="${today.slice(0,7)}" value="${shownMonth.slice(0,7)}" placeholder="YYYY-MM"></label><button class="button">View daily entries</button></form>`;
}
function applyColors() {
  const root = document.documentElement;
  for (const dir of directions) {
    const color = profile.colors?.[dir];
    root.toggleAttribute('data-custom-' + dir, validColor(color));
    if (validColor(color)) root.style.setProperty('--chosen-' + dir, color);
    else root.style.removeProperty('--chosen-' + dir);
  }
}
function refreshReminder(force = false) {
  syncReminder(() => entries, force).catch(() => { /* Keep the local suppression rule and retry when online. */ });
}
function render() {
  const inspected = $('#inspect-week')?.selectedOptions[0]?.dataset.from;
  const recentOpen = $('.recent-trends')?.open ?? false;
  applyColors();
  const names = Object.fromEntries(directions.map(d => [d, esc(profile.goals[d].name)]));
  const title = currentPage[0].toUpperCase()+currentPage.slice(1);
  document.title = 'Arche · ' + title;
  $('#header').innerHTML = header();
  const week = monday(today);
  const weekEnd = addDays(week, 6);
  const heading = currentPage === 'dashboard'
    ? `<h1 class="week-heading">
         <span class="week-label">${icon('calendar', 14)}Week of</span>
         ${dateRange(week, weekEnd)}, ${asDate(weekEnd).getFullYear()}
       </h1>`
    : `<div><h1>${title}</h1><p>${currentPage === 'calendar' ? 'Your daily unit log' : 'Your units over time'}</p></div>`;
  const bar = currentPage === 'settings' ? '<div class="page-heading"><h1>Settings</h1></div>' : `<div class="page-heading">
    ${heading}
    <div class="page-actions">
      <button class="button" data-action="setup">${icon('target', 16)}${profile.id === 'demo' ? 'Set up goals' : 'Edit goals'}</button>
      <button class="button primary" data-action="log">${icon('plus', 17)}Log units</button>
    </div>
  </div>`;
  let content = '';
  if (currentPage === 'dashboard') {
    content = `<div class="dashboard-scroll">
      <div class="dashboard-inner">
        ${bar}
        <div class="dashboard-grid"></div>
      </div>
    </div>
    <section class="goal-dock" aria-label="Log units for today">
      <div class="goal-grid">${directions.map(goalCard).join('')}</div>
    </section>`;
  } else if (currentPage === 'calendar') {
    content = monthJump() + '<div class="dashboard-grid full-calendar">' + calendarPanel(true) + '<div class="right-stack">' + dayDetail() + streakPanel() + '</div></div>';
  } else {
    if (currentPage === 'settings') content = settingsView(profile, names, window.archeTheme.get());
    else content = historyView(entries, today, names, historyFilter) + '<details class="recent-trends"><summary>Recent trends &amp; period totals</summary>' + trendPanel(true) + breakdown() + '</details>';
  }
  const isDashboard = currentPage === 'dashboard';
  const scrollTop = $('.dashboard-scroll')?.scrollTop ?? 0;
  document.body.classList.toggle('dashboard-page', isDashboard);
  $('#main').innerHTML = isDashboard ? content : bar + content;
  if (currentPage === 'trends') {
    $('.recent-trends').open = recentOpen;
    const option = inspected && $('#inspect-week').querySelector('[data-from="' + inspected + '"]');
    if (option) option.selected = true;
    showWeek();
  }
  if (isDashboard) {
    refreshDashboard();
    $('.dashboard-scroll').scrollTop = scrollTop;
  }
}

// Imports and edits share the profile lock so a tap cannot straddle a replacement.
function withLogLock(write) {
  return navigator.locks ? navigator.locks.request(historyKey(), write) : write();
}
async function saveEntry(key, nextEntry) {
  const storageKey = entryPrefix() + key;
  const write = () => {
    if (storageKey !== entryPrefix() + key) return false;
    try {
      const activeId = JSON.parse(localStorage.getItem(profileKey))?.id ?? 'demo';
      const current = JSON.parse(localStorage.getItem(historyKey()));
      if (activeId !== profile.id || (current?.revision ?? '') !== logRevision) {
        load(); render();
        notify('History changed in another tab. Please retry the edit.');
        return false;
      }
      const saved = JSON.parse(localStorage.getItem(storageKey));
      const previous = saved ?? entries[key] ?? { up: 0, down: 0 };
      const next = nextEntry(previous);
      if (!next || !persist(storageKey, next)) return false;
      entries[key] = next;
      refreshReminder();
      return true;
    } catch {
      notify('Unable to update this entry. Check device storage and try again.');
      return false;
    }
  };
  return withLogLock(write);
}

async function adjustToday(dir, delta) {
  updateDay();
  const saved = await saveEntry(today, previous => {
    const count = previous[dir] + delta;
    if (count < 0 || count > 9999) return null;
    return { ...previous, [dir]: count };
  });
  if (!saved) return;
  if (currentPage !== 'dashboard') return render();
  const focused = document.activeElement;
  refreshDashboard();
  if (focused.matches('.goal-minus[hidden], .goal-add:disabled')) {
    focused.closest('.goal-card').querySelector('button:enabled:not([hidden])')?.focus({ preventScroll: true });
  }
}

function openDialog(html) {
  if (!dialog.open) dialogOpener = document.activeElement;
  dialog.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  document.body.classList.add('modal-open');
}
function modalHead(title) {
  return '<div class="modal-head"><h2 id="modal-title">' + title + '</h2><button class="icon-btn" type="button" aria-label="Close dialog" data-action="close">' + icon('close') + '</button></div>';
}
function closeDialog() { dialog.close(); }

function historySummary(records) {
  const dates = Object.keys(records).sort();
  const start = dates[0], end = dates.at(-1);
  const total = sumEntries(records, start, end);
  const format = key => formatDate(key, { year: 'numeric', month: 'short', day: 'numeric' });
  return `<p><b>${total.days.toLocaleString()} recorded days</b><br>${format(start)} – ${format(end)}</p>
    ${directions.map(dir => `<p>${esc(profile.goals[dir].name)} · ${total[dir].toLocaleString()} units</p>`).join('')}`;
}

async function replaceHistory(records, expectedRevision) {
  const owner = profile.id;
  return withLogLock(() => {
    load();
    if (storageFailed || profile.id !== owner || logRevision !== expectedRevision) {
      throw new Error('The active history changed. Reopen the import and try again.');
    }
    const oldPrefix = entryPrefix();
    const oldKeys = Object.keys(localStorage).filter(key => key.startsWith(oldPrefix));
    const revision = crypto.randomUUID();
    // The entire new log and a recovery copy are committed in one storage write.
    // Ordinary edits continue using small per-day overrides in the new revision.
    const snapshot = JSON.stringify({ revision, entries: records, previous: entries });
    const key = historyKey();
    localStorage.setItem(key, snapshot);
    if (localStorage.getItem(key) !== snapshot) throw new Error('The saved history could not be verified.');
    load();
    if (storageFailed || logRevision !== revision || JSON.stringify(entries) !== JSON.stringify(records)) {
      throw new Error('The loaded entries could not be verified.');
    }
    for (const oldKey of oldKeys) localStorage.removeItem(oldKey);
    refreshReminder(); render();
    return revision;
  });
}

function importHistoryDialog() {
  const demo = profile.id === 'demo' ? structuredClone(profile) : null;
  const originalRevision = logRevision;
  openDialog(`<form id="history-form">
    ${modalHead('Import history')}
    <div class="form-body">
      <label>History CSV<input required name="history-file" type="file" accept=".csv,text/csv"></label>
      <p class="form-intro">Use date, increase_unit and decrease_unit. Dates use YYYY-MM-DD. Leave both counts blank for an unlogged day.</p>
      <div class="history-summary" role="status"></div>
    </div>
    <div class="form-footer"><button type="button" class="button" data-action="close">Cancel</button>
      <button class="button primary" type="submit" disabled>Replace entries</button></div>
  </form>`);
  const form = $('#history-form');
  const input = form.elements['history-file'];
  const submit = form.querySelector('[type="submit"]');
  const summary = form.querySelector('.history-summary');
  let parsed;
  input.onchange = async () => {
    parsed = null;
    submit.disabled = true;
    summary.textContent = '';
    const file = input.files[0];
    if (!file) return;
    try {
      const result = readHistoryCsv(await file.text(), dayKey());
      if (input.files[0] !== file || !form.isConnected) return;
      parsed = result;
      summary.innerHTML = historySummary(result.entries) +
        `<p>${result.blankDays.toLocaleString()} blank dates skipped. This will replace the ${Object.keys(entries).length.toLocaleString()} entries in ${esc(profile.name)}’s log.</p>`;
      submit.disabled = false;
    } catch (error) {
      if (input.files[0] === file) summary.textContent = error.message;
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (!parsed || submit.disabled) return;
    submit.disabled = true;
    try {
      let demoEntries;
      let revision;
      if (demo) {
        await withLogLock(() => {
          load();
          if (storageFailed || profile.id !== 'demo' || logRevision !== originalRevision) throw new Error('The active history changed. Open the import again.');
          demoEntries = entries;
          activateProfile({ ...demo, name:'My profile' }, parsed.entries);
          revision = logRevision;
          render();
        });
      } else revision = await replaceHistory(parsed.entries, originalRevision);
      openDialog(`${modalHead('History imported')}<div class="form-body history-summary">${historySummary(entries)}</div>
        <div class="form-footer"><button class="button" id="undo-import">Undo import</button>
          <button class="button primary" data-action="close">Done</button></div>`);
      $('#undo-import').onclick = async event => {
        event.currentTarget.disabled = true;
        try {
          const history = JSON.parse(localStorage.getItem(historyKey()));
          if (history?.revision !== revision) throw new Error('The active history changed.');
          if (demo) {
            await withLogLock(() => {
              load();
              if (logRevision !== revision) throw new Error('The active history changed.');
              const importedKey = historyKey(), prefix = entryPrefix();
              localStorage.setItem('arche:history:v1:demo', JSON.stringify({ revision:crypto.randomUUID(), entries:demoEntries }));
              localStorage.setItem(profileKey, JSON.stringify(demo));
              localStorage.removeItem(importedKey);
              for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k);
              load(); refreshReminder(); render();
            });
          } else await replaceHistory(history.previous, revision);
          closeDialog();
          notify('Previous history restored.');
        } catch (error) {
          dialog.querySelector('.history-summary').textContent = error.message;
        }
      };
    } catch (error) {
      summary.textContent = 'Import could not finish. ' + error.message;
      submit.disabled = false;
    }
  };
}

function goalForm() {
  const personal = profile.id !== 'demo';
  const fields = directions.map(dir => {
    const goal = profile.goals[dir];
    return '<fieldset class="goal-fieldset ' + dir + '"><legend>' + icon(dir,15) + (dir === 'up' ? 'Increase' : 'Decrease') + '</legend><label>Activity<input required maxlength="45" name="' + dir + '-name" value="' + esc(goal.name) + '" placeholder="' + (dir === 'up' ? 'Exercise' : 'Alcohol') + '"></label><label>One unit equals<input required maxlength="60" name="' + dir + '-unit" value="' + esc(goal.unit) + '"></label><label>Weekly ' + (dir === 'up' ? 'minimum' : 'maximum') + ' in units<input required type="number" min="' + (dir === 'up' ? 1 : 0) + '" max="9999" step="1" inputmode="numeric" name="' + dir + '-target" value="' + goal.target + '"></label></fieldset>';
  }).join('');
  openDialog('<form id="setup-form">' + modalHead(personal ? 'Profile & goals' : 'Set up your goals') + '<div class="form-body"><p class="form-intro">' + (personal ? 'Your settings apply to the entries in this profile.' : 'Choose one activity to increase and one to reduce. Your personal calendar starts empty.') + '</p><label>Profile name<input name="profile-name" required maxlength="35" autocomplete="given-name" placeholder="Your name" value="' + (personal ? esc(profile.name) : '') + '"></label><div class="goal-fields">' + fields + '</div></div><div class="form-footer"><button type="button" class="button" data-action="close">Cancel</button><button class="button primary" type="submit">' + icon('check',16) + 'Save goals</button></div></form>');
}
function logDialog(key) {
  const entry = entries[key] || { up:0, down:0 };
  const logField = dir => '<div class="log-row ' + dir + '"><div><span class="log-direction">' + icon(dir,14) + (dir === 'up' ? 'Increase' : 'Decrease') + '</span><label for="units-' + dir + '">' + esc(profile.goals[dir].name) + '</label><p>1 unit = ' + esc(profile.goals[dir].unit) + '</p></div><div class="stepper"><button type="button" aria-label="Subtract one ' + esc(profile.goals[dir].name) + ' unit" data-step="-1" data-dir="' + dir + '">' + icon('minus',15) + '</button><input id="units-' + dir + '" aria-label="' + esc(profile.goals[dir].name) + ' units" name="' + dir + '" type="number" min="0" max="9999" step="1" required inputmode="numeric" value="' + entry[dir] + '"><button type="button" aria-label="Add one ' + esc(profile.goals[dir].name) + ' unit" data-step="1" data-dir="' + dir + '">' + icon('plus',15) + '</button></div></div>';
  openDialog('<form id="log-form">' + modalHead('Log units') + '<div class="form-body"><label>Date<input name="date" type="date" required min="0001-01-01" max="' + today + '" value="' + key + '"></label><p class="form-intro entry-hint">' + (entries[key] ? 'Edit the totals for this day.' : 'Enter a total for each goal, including zero.') + '</p>' + directions.map(logField).join('') + (profile.id === 'demo' ? '<p class="demo-note">Editing the demo profile. <button data-action="setup" type="button">Set up my goals</button></p>' : '') + '</div><div class="form-footer"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary">' + icon('check',16) + 'Save entry</button></div></form>');
}
async function install() {
  if (installPrompt) {
    await installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    return;
  }
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  openDialog(modalHead('Install Arche') + '<div class="form-body install-info">' + (standalone ? '<p>Arche is running as an installed app.</p>' : '<p><b>iPhone or iPad</b><br>Open Arche in Safari, tap Share, then Add to Home Screen.</p><p><b>Android</b><br>Open Arche in Chrome, open the browser menu, then choose Install app or Add to Home screen.</p>') + '<p>Your entries are saved on this device.</p></div><div class="form-footer"><button class="button primary" data-action="close">Done</button></div>');
}

function hideMenu() {
  const menu = $('#profile-menu');
  if (menu) menu.hidden = true;
  $('[data-action="profile-menu"]')?.setAttribute('aria-expanded','false');
}
document.addEventListener('click', event => {
  const graph = event.target.closest('.history-svg');
  if (graph) {
    const select = $('#inspect-week');
    const box = graph.getBoundingClientRect();
    const relative = (event.clientX - box.left) / box.width;
    select.value = String(Math.min(select.length - 1, Math.floor(Math.max(0, relative) * select.length)));
    showWeek();
    return;
  }
  const button = event.target.closest('button');
  if (!event.target.closest('.profile-wrap')) hideMenu();
  if (!button || button.disabled) return;
  if (button.dataset.quick) {
    adjustToday(button.dataset.dir, Number(button.dataset.quick));
    return;
  }
  if (button.dataset.historyInterval) {
    historyFilter.interval = button.dataset.historyInterval;
    render();
    document.querySelector('[data-history-interval="' + historyFilter.interval + '"]').focus({preventScroll:true});
    return;
  }
  if (button.dataset.period) {
    period = button.dataset.period;
    render();
    $('[data-period="' + period + '"]')?.focus({preventScroll:true});
    return;
  }
  if (button.dataset.date) {
    selectedDay = button.dataset.date;
    if (currentPage === 'calendar') {
      render();
      $('[data-date="' + selectedDay + '"]')?.focus({preventScroll:true});
      if (matchMedia('(max-width: 760px)').matches) logDialog(selectedDay);
    } else logDialog(selectedDay);
    return;
  }
  if (button.dataset.step) {
    const field = $('#units-'+button.dataset.dir);
    field.value = Math.max(0, Math.min(9999, (parseInt(field.value,10) || 0) + Number(button.dataset.step)));
    return;
  }
  const action = button.dataset.action;
  if (action !== 'profile-menu' && button.closest('.menu')) hideMenu();
  switch (action) {
    case 'profile-menu': {
      const menu = $('#profile-menu');
      menu.hidden = !menu.hidden;
      button.setAttribute('aria-expanded',String(!menu.hidden));
      break;
    }
    case 'reset-colors': setColors({}); break;
    case 'export-csv': load(); if (!storageFailed) downloadFile('arche-entries-' + today + '.csv', exportCsv(entries), 'text/csv;charset=utf-8'); break;
    case 'backup': load(); if (!storageFailed) downloadFile('arche-backup-' + today + '.json', JSON.stringify(backupData(profile, entries, window.archeTheme.get()), null, 2), 'application/json'); break;
    case 'restore': restoreDialog(); break;
    case 'setup': goalForm(); break;
    case 'import': importHistoryDialog(); break;
    case 'install': install(); break;
    case 'log': logDialog(today); break;
    case 'edit-selected': logDialog(selectedDay); break;
    case 'close': closeDialog(); break;
    case 'prev-month': case 'next-month': {
      shownMonth = monthStart(shownMonth,action === 'prev-month' ? -1 : 1);
      selectedDay = shownMonth === monthStart(today) ? today : shownMonth;
      render();
      $('[data-action="' + action + '"]:not(:disabled)')?.focus({preventScroll:true});
      break;
    }
  }
});
dialog.addEventListener('close', () => {
  document.body.classList.remove('modal-open');
  if (dialogOpener?.isConnected) dialogOpener.focus({preventScroll:true});
});
dialog.addEventListener('change', event => {
  if (event.target.name !== 'date' || !event.target.validity.valid) return;
  const entry = entries[event.target.value];
  for (const dir of directions) $('#units-'+dir).value = entry?.[dir] ?? 0;
  $('.entry-hint').textContent = entry ? 'Edit the totals for this day.' : 'Enter a total for each goal, including zero.';
});
dialog.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  if (form.id === 'setup-form') {
    for (const input of form.querySelectorAll('input:not([type="number"])')) {
      if (!input.value.trim()) {
        input.setCustomValidity('Enter a value.');
        input.reportValidity();
        return;
      }
    }
    const goals = {};
    for (const dir of directions) goals[dir] = { name:data.get(dir+'-name').trim(), unit:data.get(dir+'-unit').trim(), target:Number(data.get(dir+'-target')) };
    const next = { ...profile, id:profile.id === 'demo' ? 'personal' : profile.id, name:data.get('profile-name').trim(), goals };
    if (!persist(profileKey,next)) return;
    load(); refreshReminder();
    shownMonth = monthStart(today);
    selectedDay = today;
    closeDialog();
    render();
    $('[data-action="log"]')?.focus({preventScroll:true});
    notify('Goals saved.');
  } else if (form.id === 'log-form') {
    const key = data.get('date');
    if (!key || key > today) return;
    const entry = { up:Number(data.get('up')), down:Number(data.get('down')) };
    if (!await saveEntry(key, () => entry)) return;
    selectedDay = key;
    shownMonth = monthStart(key);
    closeDialog();
    render();
    $('[data-date="' + key + '"]')?.focus({preventScroll:true});
    notify('Entry saved for ' + formatDate(key,{month:'short',day:'numeric'}) + '.');
  }
});
dialog.addEventListener('input', event => event.target.setCustomValidity?.(''));
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dialog.open) hideMenu(); });
window.addEventListener('hashchange', () => {
  currentPage = validPage();
  if (dialog.open) closeDialog();
  render();
  window.scrollTo(0,0);
  $('#main').focus({preventScroll:true});
});
window.addEventListener('resize', () => {
  const chart = $('.trend-plot');
  if (chart) chart.outerHTML = plot(trendBuckets(entries, period, today), currentPage === 'trends');
});
window.addEventListener('storage', event => {
  if (!event.key || event.key === profileKey || event.key === historyKey() || event.key.startsWith(entryPrefix())) {
    if (dialog.open && (event.key === profileKey || event.key === historyKey() || !event.key)) closeDialog();
    load(); refreshReminder(); render();
  }
});
function updateDay() {
  const now = dayKey();
  if (now === today) return;
  if (shownMonth === monthStart(today)) shownMonth = monthStart(now);
  if (selectedDay === today) selectedDay = now;
  today = now;
  load(); render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateDay(); });
setInterval(updateDay,60000);
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; });
load();
render();
refreshReminder(true);
window.addEventListener('online', () => refreshReminder(true));
if (storageFailed) notify('Device storage is unavailable. Check your browser settings.');
if (!window.ArcheDevice && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => notify('Offline setup is unavailable. Reopen Arche while online to try again.'));

function setColors(colors) {
  const next = { ...profile, colors };
  if (!persist(profileKey, next)) return;
  profile = next;
  render();
}
document.addEventListener('change', event => {
  const field = event.target;
  if (field.dataset.color && directions.includes(field.dataset.color) && validColor(field.value)) {
    setColors({ ...profile.colors, [field.dataset.color]:field.value });
  }
  if (field.id === 'inspect-week') showWeek();
  if (field.id === 'theme-choice') {
    try { window.archeTheme.set(field.value); }
    catch { field.value = window.archeTheme.get(); notify('Unable to save the theme on this device.'); }
  }
  if (field.form?.id === 'reminder-form' && field.name === 'cadence') updateReminderForm(field.form);
});
document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.matches('.history-range')) {
    event.preventDefault();
    const start = form.elements.start.value, end = form.elements.end.value;
    if (start > end) { notify('Choose an end date on or after the start date.'); return; }
    Object.assign(historyFilter,{start,end});
    render();
    return;
  }
  if (form.matches('.month-jump')) {
    event.preventDefault();
    const month = form.elements.month.value;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > today.slice(0,7) || Number(month.slice(0,4)) < 1000) return;
    shownMonth = month + '-01';
    selectedDay = month === today.slice(0,7) ? today : shownMonth;
    render();
  }
  if (form.id !== 'reminder-form') return;
  event.preventDefault();
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    const cadence = form.elements.cadence.value;
    if (cadence === 'off') await disableReminder();
    else await enableReminder({ cadence, weekday:Number(form.elements.weekday.value), time:form.elements.time.value }, () => entries);
    refreshReminder();
    render(); notify('Reminder settings saved.');
  } catch (error) {
    form.querySelector('#reminder-help').textContent = error.message;
  } finally { submit.disabled = false; }
});

// Stage the new history under a fresh id. Switching the profile pointer commits
// the whole log and goal pair together, even if a large file exhausts storage.
function activateProfile(next, records, theme) {
  const oldTheme = window.archeTheme.get();
  const oldId = profile.id;
  const oldPrefix = 'arche:entry:v1:' + oldId;
  const oldKey = historyKey();
  const id = crypto.randomUUID();
  const key = 'arche:history:v1:' + id;
  const revision = crypto.randomUUID();
  const snapshot = JSON.stringify({ revision, entries:records });
  localStorage.setItem(key, snapshot);
  try {
    if (localStorage.getItem(key) !== snapshot) throw new Error('Unable to verify backup storage.');
    if (theme) window.archeTheme.set(theme);
    localStorage.setItem(profileKey, JSON.stringify({ ...next, id }));
  } catch (e) {
    localStorage.removeItem(key);
    if (theme && window.archeTheme.get() !== oldTheme) window.archeTheme.set(oldTheme);
    throw e;
  }
  load();
  localStorage.removeItem(oldKey);
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith(oldPrefix + ':') || k.startsWith(oldPrefix + '@')) localStorage.removeItem(k);
  }
  refreshReminder();
}
function restoreDialog() {
  const owner = profile.id, revision = logRevision;
  openDialog(`<form id="restore-form">${modalHead('Restore backup')}<div class="form-body"><label>Arche backup file<input type="file" name="file" accept=".json,application/json" required></label>
    <p class="form-intro">Restoring replaces this device’s profile, goals, daily entries and appearance. Reminder permissions stay with the device.</p><div class="history-summary" role="status"></div></div>
    <div class="form-footer"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary" disabled>Restore backup</button></div></form>`);
  const form = $('#restore-form'), field = form.elements.file;
  const button = form.querySelector('[type=submit]'), summary = form.querySelector('.history-summary');
  let parsed;
  field.onchange = async () => {
    const file = field.files[0];
    parsed = null; button.disabled = true; summary.textContent = '';
    if (!file) return;
    try {
      const result = parseBackup(await file.text(), dayKey());
      if (!form.isConnected || field.files[0] !== file) return;
      parsed = result;
      const dates = Object.keys(result.entries).sort();
      summary.textContent = [result.profile.name, result.profile.goals.up.name + ' / ' + result.profile.goals.down.name, dates.length.toLocaleString() + ' recorded days', dates.length ? dates[0] + ' – ' + dates.at(-1) : ''].filter(Boolean).join(' · ');
      button.disabled = false;
    } catch (e) { if (field.files[0] === file) summary.textContent = e.message; }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (!parsed || button.disabled) return;
    button.disabled = true;
    try {
      await withLogLock(() => {
        load();
        if (storageFailed || owner !== profile.id || revision !== logRevision) throw new Error('The active profile changed. Open the backup again.');
        activateProfile(parsed.profile, parsed.entries, parsed.theme);
      });
      shownMonth = monthStart(today); selectedDay = today;
      closeDialog(); render(); notify('Backup restored.');
    } catch (e) { summary.textContent = e.message; button.disabled = false; }
  };
}
