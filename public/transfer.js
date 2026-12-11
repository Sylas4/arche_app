import { asDate, dayKey, directions } from './model.js';

export const defaultColors = { up: '#519961', down: '#d47867' };
export const validColor = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
export function exportCsv(entries) {
  return ['date,increase_unit,decrease_unit', ...Object.keys(entries).sort().map(key => [key, entries[key].up, entries[key].down].join(','))].join('\r\n') + '\r\n';
}
export function backupData(profile, entries, theme) {
  return { app: 'Arche', version: 1, savedAt: new Date().toISOString(), profile: { name: profile.name, goals: profile.goals, colors: profile.colors || {} }, theme, entries };
}
export function parseBackup(text, today) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Choose a valid Arche JSON backup.'); }
  if (data?.app !== 'Arche' || data.version !== 1) throw new Error('Unsupported Arche backup version.');
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const string = (s, max) => typeof s === 'string' && s.trim() && s.length <= max;
  const count = v => Number.isInteger(v) && v >= 0 && v <= 9999;
  const p = data.profile;
  if (!string(p?.name, 35) || !object(p.colors) || !['light','dark','system'].includes(data.theme)) throw new Error('Invalid profile or appearance settings.');
  const goals = {}, colors = {};
  for (const dir of directions) {
    const g = p.goals?.[dir];
    if (!string(g?.name, 45) || !string(g?.unit, 60) || !count(g?.target) || (dir === 'up' && g.target === 0)) throw new Error('Invalid goal in backup.');
    goals[dir] = { name: g.name.trim(), unit: g.unit.trim(), target: g.target };
    if (dir in p.colors) {
      if (!validColor(p.colors[dir])) throw new Error('Invalid goal color.');
      colors[dir] = p.colors[dir];
    }
  }
  if (!object(data.entries)) throw new Error('The daily log is missing.');
  const entries = {};
  for (const [date, e] of Object.entries(data.entries)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || dayKey(asDate(date)) !== date || date > today || !count(e?.up) || !count(e?.down)) throw new Error('Invalid date or unit count in backup.');
    entries[date] = { up: e.up, down: e.down };
  }
  return { profile: { name: p.name.trim(), goals, colors }, entries, theme: data.theme };
}
export function downloadFile(name, content, type) {
  if (window.ArcheDevice) return window.ArcheDevice.exportFile(name, content, type);
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
