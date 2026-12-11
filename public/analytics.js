import { monthStart, dateRange, addDays, asDate, directions, formatDate, monday } from './model.js';

export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const number = value => value == null ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: 1 });
const bucket = () => ({ up: 0, down: 0, days: 0 });

export function analytics(entries, today) {
  const sums = new Map(), byDay = weekdays.map(bucket);
  const current = monday(today);
  let first = current;
  for (const [date, counts] of Object.entries(entries)) {
    if (date > today) continue;
    const week = monday(date);
    if (week < first) first = week;
    if (!sums.has(week)) sums.set(week, bucket());
    for (const group of [sums.get(week), byDay[(asDate(date).getDay() + 6) % 7]]) {
      group.days++;
      for (const dir of directions) group[dir] += counts[dir];
    }
  }
  const weeks = [], completed = bucket();
  for (let from = first; from <= current; from = addDays(from, 7)) {
    const data = sums.get(from) || bucket();
    weeks.push({ from, partial: from === current, ...data });
    if (from < current && data.days) {
      completed.days++;
      for (const dir of directions) completed[dir] += data[dir];
    }
  }
  return { weeks, byDay, completed };
}

const monthName = date => formatDate(date, { month: 'short', year: 'numeric' });
const average = (group, dir) => group.days ? group[dir] / group.days : null;

function historyPlot(periods, dir, max, name) {
  const width = 100 / periods.length;
  const bars = periods.map((item, index) => {
    if (!item.days) return '';
    const height = Math.max(0.8, 88 * item[dir] / max);
    return `<rect x="${(index + .1) * width}%" y="${94 - height}%" width="${width * .8}%" height="${height}%" fill="currentColor"><title>${item.from} · ${item[dir]} units</title></rect>`;
  }).join('');
  return `<figure class="history-figure"><figcaption><i class="swatch ${dir}"></i>${name}</figcaption>
    <div class="history-line"><div class="scale"><span>${max}</span><span>0</span></div>
    <svg class="history-svg ${dir}" role="img" aria-label="${name}, totals in units">
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path class="history-guides" d="M0 6H100 M0 50H100 M0 94H100"/>
        </svg>${bars}<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"><path class="selected-guide"/></svg></svg></div></figure>`;
}

export function historyView(entries, today, names, filter = {}) {
  const { byDay, completed } = analytics(entries, today);
  const { interval = 'week', start = today.slice(0,4) + '-01-01', end = today } = filter;
  const labels = { day:'Daily', week:'Weekly', month:'Monthly' };
  const periods = [];
  for (let from = start; from <= end;) {
    const naturalStart = interval === 'week' ? monday(from) : interval === 'month' ? monthStart(from) : from;
    const naturalEnd = interval === 'week' ? addDays(naturalStart,6) : interval === 'month' ? addDays(monthStart(from,1),-1) : from;
    const to = naturalEnd < end ? naturalEnd : end;
    const item = { from, to, partial: from !== naturalStart || to !== naturalEnd || to === today, ...bucket() };
    for (let key = from; key <= to; key = addDays(key,1)) {
      if (!entries[key]) continue;
      item.days++;
      for (const dir of directions) item[dir] += entries[key][dir];
    }
    periods.push(item);
    from = addDays(to,1);
  }
  const max = periods.reduce((n,w) => Math.max(n,w.up,w.down),1);
  const highest = Math.max(1, ...byDay.flatMap(b => directions.map(dir => average(b, dir) ?? 0)));
  const current = periods.at(-1);
  const kpis = directions.map(dir => `<div class="panel average-card ${dir}"><h2><i class="swatch ${dir}"></i>${names[dir]}</h2><strong>${number(average(completed, dir))}</strong><span>units / week</span></div>`).join('');
  const periodOptions = periods.map(({from,to,days,up,down,partial}, index) => {
    const label = from === to ? formatDate(from,{month:"short",day:"numeric"}) : dateRange(from,to);
    return `<option value="${index}" data-from="${from}" data-up="${up}" data-down="${down}" data-days="${days}" ${index === periods.length - 1 ? 'selected' : ''}>${label}, ${to.slice(0,4)}${partial ? ' · partial' : ''}</option>`;
  }).reverse().join('');
  const groups = byDay.map((b, i) => `<div class="weekday-group"><div class="bar-pair">${directions.map(dir => {
    const value = average(b, dir);
    return `<div class="bar-column ${dir}" aria-label="${weekdays[i]}, ${names[dir]}, ${value == null ? 'no logs' : number(value) + ' units'}"><small>${number(value)}</small><i style="height:${value == null ? 0 : value / highest * 72}px"></i></div>`;
  }).join('')}</div><b>${weekdays[i]}</b></div>`).join('');
  return `<section class="analytics-section" aria-label="Weekly averages"><div class="section-title"><h2>Weekly averages</h2><span>${completed.days.toLocaleString()} completed weeks with entries</span></div>
    <div class="average-grid">${kpis}</div></section>
    <section class="panel history-panel"><div class="section-title"><h2>${labels[interval]} history</h2><span>Units per ${interval}</span></div>
    <div class="segmented" aria-label="History interval">${Object.entries(labels).map(([key,label]) => `<button data-history-interval="${key}" aria-pressed="${key === interval}" class="${key === interval ? 'active' : ''}">${label}</button>`).join('')}</div>
    <form class="history-range"><label>From<input type="date" name="start" min="1000-01-01" max="${today}" value="${start}" required></label><label>Through<input type="date" name="end" min="1000-01-01" max="${today}" value="${end}" required></label><button class="button">Apply range</button></form>
    ${directions.map(dir => historyPlot(periods, dir, max, names[dir])).join('')}
    <div class="history-axis"><span>${monthName(periods[0].from)}</span><span>${monthName(periods[Math.floor((periods.length - 1) / 2)].from)}</span><span>${monthName(end)}</span></div>
    ${end === today ? `<p class="history-note">Current ${interval} · partial · ${current.days} ${current.days === 1 ? 'day' : 'days'} logged</p>` : ''}
    <div class="week-inspector"><label>Inspect ${interval} <select id="inspect-week" aria-label="Inspect ${interval}">${periodOptions}</select></label><output id="week-reading"></output></div></section>
    <section class="panel weekday-panel"><div class="section-title"><h2>Average by weekday</h2></div>
    <p>Units per logged day, including recorded zeros.</p><div class="weekday-chart">${groups}</div>
    <div class="legend">${directions.map(dir => `<span><i class="swatch ${dir}"></i>${names[dir]}</span>`).join('')}</div></section>`;
}
