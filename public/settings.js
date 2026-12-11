import { defaultColors } from './transfer.js';
import { reminder, supportMessage } from './reminders.js';
import { weekdays } from './analytics.js';

const option = (value, label, active) => `<option value="${value}" ${String(active) === String(value) ? 'selected' : ''}>${label}</option>`;
export function settingsView(profile, names, theme) {
  const alerts = reminder();
  const cadence = alerts?.cadence || 'off';
  return `<div class="settings-grid"><section class="panel settings-panel"><h2>Appearance</h2>
    <label>Theme<select id="theme-choice" aria-label="Theme">${['system','light','dark'].map((v,i) => option(v,['Use device setting','Light','Dark'][i],theme)).join('')}</select></label>
    <div class="color-fields">${['up','down'].map(dir => `<label class="color-row"><span><small>${dir === 'up' ? 'Increase' : 'Decrease'}</small>${names[dir]}</span><input aria-label="${names[dir]} color" data-color="${dir}" type="color" value="${profile.colors?.[dir] || defaultColors[dir]}"></label>`).join('')}</div>
    <button class="text-action" data-action="reset-colors">Restore default colors</button></section>
    <section class="panel settings-panel"><h2>Reminders</h2><p>Daily reminders skip logged days. Weekly reminders skip any Monday–Sunday week with an entry.</p>
    <form id="reminder-form"><label>Frequency<select name="cadence" aria-label="Frequency">${['off','daily','weekly'].map((v,i) => option(v,['Off','Daily','Weekly'][i],cadence)).join('')}</select></label>
    <div class="reminder-options"><label id="weekday-field" ${cadence !== 'weekly' ? 'hidden' : ''}>Day<select name="weekday" aria-label="Day">${weekdays.map((v,i) => option(i,v,alerts?.weekday ?? 6)).join('')}</select></label>
    <label id="time-field" ${cadence === 'off' ? 'hidden' : ''}>Local time<input type="time" required name="time" value="${alerts?.time || '20:00'}"></label></div>
    <p id="reminder-help" role="status">${cadence === 'off' ? 'Reminders are off on this device.' : 'Scheduled in ' + alerts.zone + '.'}</p>
    <button class="button" type="submit">Save reminder</button></form></section>
    <section class="panel settings-panel"><h2>Daily entries</h2><p>Export a CSV for your spreadsheet or replace your daily log with a three-column CSV.</p>
    <code>date,increase_unit,decrease_unit</code><div class="settings-actions"><button class="button" data-action="export-csv">Export CSV</button><button class="button" data-action="import">Import CSV</button></div></section>
    <section class="panel settings-panel"><h2>Backup &amp; transfer</h2><p>Save your profile, goals, entries, colors and theme in one file. To move to another device, open Arche there and restore the file.</p>
    <div class="settings-actions"><button class="button" data-action="backup">Download backup</button><button class="button" data-action="restore">Restore backup</button></div></section></div>`;
}
export function updateReminderForm(form) {
  const cadence = form.elements.cadence.value;
  form.querySelector('#weekday-field').hidden = cadence !== 'weekly';
  form.querySelector('#time-field').hidden = cadence === 'off';
  form.querySelector('#reminder-help').textContent = cadence === 'off' ? 'Save to turn reminders off.' : supportMessage() || 'The reminder server uses your time zone and last logged date to schedule delivery.';
}
