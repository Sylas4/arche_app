export const directions = ['up', 'down'];
export const sampleGoals = {
  up: { name: 'Exercise', unit: '30 min of exercise', target: 8 },
  down: { name: 'Alcohol', unit: '1 drink', target: 5 }
};

export function dayKey(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function asDate(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function addDays(key, offset) {
  const date = asDate(key);
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}

export function monday(key) {
  return addDays(key, -((asDate(key).getDay() + 6) % 7));
}

export function monthStart(key, offset = 0) {
  const date = asDate(key);
  return dayKey(new Date(date.getFullYear(), date.getMonth() + offset, 1, 12));
}

export function formatDate(key, options) {
  return asDate(key).toLocaleDateString('en-US', options);
}

export function dateRange(from, to) {
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  const start = formatDate(from, { month: 'short', day: 'numeric', ...(!sameYear && { year: 'numeric' }) });
  const end = formatDate(to, { day: 'numeric', ...(!sameMonth && { month: 'short' }) });
  return start + ' – ' + end;
}

export function sumEntries(entries, from, to) {
  const sum = { up: 0, down: 0, days: 0 };
  for (const [key, entry] of Object.entries(entries)) {
    if (key >= from && key <= to) {
      sum.up += entry.up;
      sum.down += entry.down;
      sum.days++;
    }
  }
  return sum;
}

export function streak(entries, today) {
  let key = entries[today] ? today : addDays(today, -1);
  let length = 0;
  while (entries[key]) {
    length++;
    key = addDays(key, -1);
  }
  return length;
}

export function trendBuckets(entries, period, end) {
  const count = { day: 7, week: 6, month: 6 }[period];
  return Array.from({ length: count }, (_, index) => {
    const back = index - count + 1;
    let from = addDays(end, back), to = from;
    if (period === 'week') {
      from = addDays(monday(end), back * 7);
      to = addDays(from, 6);
    }
    if (period === 'month') {
      from = monthStart(end, back);
      to = addDays(monthStart(from, 1), -1);
    }
    if (to > end) to = end;
    const labelOptions = period === 'day' ? { weekday: 'short' } : period === 'week' ? { month: 'numeric', day: 'numeric' } : { month: 'short' };
    return { from, to, label: formatDate(from, labelOptions), ...sumEntries(entries, from, to) };
  });
}

export function sampleEntries(today) {
  const entries = {};
  const sequence = [[1, 2], [2, 1], [1, 1], [2, 0], [0, 1], [2, 0], [1, 1]];
  for (let ago = 165; ago >= 0; ago--) {
    const key = addDays(today, -ago);
    if (ago === 7 || (ago > 7 && (ago % 11 === 0 || ago % 17 === 0))) continue;
    const seed = Math.floor(asDate(key).getTime() / 86400000);
    const values = ago < 7 ? sequence[6 - ago] : [Math.abs(seed * 13 + Math.floor(seed / 3)) % 4, Math.abs(seed + Math.floor(seed / 5)) % 3];
    entries[key] = { up: values[0], down: values[1] };
  }
  return entries;
}
