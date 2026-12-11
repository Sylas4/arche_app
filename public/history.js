import { asDate, dayKey } from './model.js';

// Each supported CSV field is an ISO date or a whole-unit count.
export function readHistoryCsv(text, today) {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r\n|\n|\r/);
  const delimiter = [',', ';', '\t'].find(char => lines[0].includes(char));
  const fields = line => line.split(delimiter).map(value => value.trim().replace(/^"(.*)"$/, '$1').trim());
  const header = fields(lines[0]).map(value => value.toLowerCase());
  const columns = ['date', 'increase_unit', 'decrease_unit'].map(name => header.indexOf(name));
  if (header.length !== 3 || columns.includes(-1)) {
    throw new Error('Use the columns date, increase_unit and decrease_unit.');
  }
  const entries = {};
  const seen = new Set();
  let blankDays = 0;
  for (let index = 1; index < lines.length; index++) {
    if (!lines[index].trim()) continue;
    const cells = fields(lines[index]);
    const [date, up, down] = columns.map(column => cells[column]);
    const row = 'Row ' + (index + 1);
    if (cells.length !== 3 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || dayKey(asDate(date)) !== date) {
      throw new Error(row + ' needs a valid YYYY-MM-DD date and two count columns.');
    }
    if (seen.has(date)) throw new Error(row + ' repeats the date ' + date + '.');
    seen.add(date);
    if (up === '' && down === '') {
      blankDays++;
      continue;
    }
    if (date > today) throw new Error(row + ' has units on a future date.');
    if (![up, down].every(value => /^\d+$/.test(value) && Number(value) <= 9999)) {
      throw new Error(row + ' needs two whole-unit counts between 0 and 9999.');
    }
    entries[date] = { up: Number(up), down: Number(down) };
  }
  if (!Object.keys(entries).length) throw new Error('The file has no recorded days to import.');
  return { entries, blankDays };
}
