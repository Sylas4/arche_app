import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { analytics } from '../public/analytics.js';
import { exportCsv, backupData, parseBackup } from '../public/transfer.js';
import { sampleGoals } from '../public/model.js';
import { readHistoryCsv } from '../public/history.js';
import { reminderService } from '../reminders.mjs';

const today = '2026-01-09';
const entries = { '2025-12-15': {up:0,down:0}, '2025-12-29': {up:5,down:2}, '2026-01-02': {up:1,down:4}, [today]: {up:10,down:12} };
test('Aligned totals include gaps, recorded zeros, the year boundary and the ongoing week', () => {
  const stats = analytics(entries,today);
  assert.deepEqual(stats.weeks.map(w => [w.from,w.up,w.down,w.days,w.partial]), [
    ['2025-12-15',0,0,1,false],['2025-12-22',0,0,0,false],['2025-12-29',6,6,2,false],['2026-01-05',10,12,1,true]
  ]);
  assert.deepEqual(stats.completed,{up:6,down:6,days:2});
  assert.deepEqual(stats.byDay[0],{up:5,down:2,days:2});
  assert.deepEqual(stats.byDay[4],{up:11,down:16,days:2});
  assert.equal(analytics({},today).weeks.length,1);
});
test('CSV round trip keeps logged zero, rejects invalid rows and requires exactly three named columns', () => {
  const csv = exportCsv(entries);
  assert.equal(csv.split('\r\n')[0],'date,increase_unit,decrease_unit');
  assert.deepEqual(readHistoryCsv(csv,today).entries,entries);
  for (const text of [csv.replace('date,','x,'),csv.replace('decrease_unit','decrease_unit,other'),csv.replace('2025-12-15','2025-02-30'),csv.replace('0,0','1.5,0'),csv.replace('0,0','0,'), csv.replace('2025-12-15','2025-12-29')]) {
    assert.throws(() => readHistoryCsv(text,today));
  }
});
test('Portable backup round trip and validation', () => {
  const profile = { id:'private-id',name:'Test',goals:sampleGoals,colors:{up:'#1255cd'} };
  const make = () => backupData(profile,entries,'dark');
  const out = parseBackup(JSON.stringify(make()),today);
  assert.deepEqual(out.entries,entries);
  assert.deepEqual(out.profile,{name:profile.name,goals:sampleGoals,colors:profile.colors});
  assert.equal(out.theme,'dark');
  for (const modify of [b => b.version++, b => b.profile.colors = {up:'invalid'}, b => b.entries = {'not-a-date':{}}, b => b.entries = {[today]:{up:-1,down:0}}, b => b.entries = null]) {
    const b = make(); modify(b); assert.throws(() => parseBackup(JSON.stringify(b),today));
  }
  assert.deepEqual(parseBackup(JSON.stringify({...make(),entries:{}}),today).entries,{});
});
test('Reminder eligibility uses local day, chosen weekday and Monday week boundaries', () => {
  const { due } = globalThis.ArcheReminderClock;
  const monday = new Date('2026-01-04T23:15:00Z');
  const daily = {time:'00:15',zone:'Europe/Stockholm',cadence:'daily',lastLogged:'2026-01-04'};
  assert.ok(due(daily,monday));
  assert.equal(due({...daily,lastLogged:'2026-01-05'},monday),false);
  assert.equal(due({...daily,time:'00:16'},monday),false);
  const weekly = {...daily,cadence:'weekly',weekday:0};
  assert.ok(due(weekly,monday));
  assert.equal(due({...weekly,weekday:6},monday),false);
  const friday = new Date('2026-01-09T20:00:00Z');
  assert.equal(due({...weekly,weekday:4,lastLogged:'2026-01-05'},friday),false);
});
test('Scheduler persists subscriptions and sends only once, then respects updated logs and cancellation', async t => {
  const dir = await mkdtemp(join(tmpdir(),'arche-scheduler-'));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const calls = [];
  const send = async (endpoint, request) => { calls.push(request); return new Response(null,{status:201}); };
  let service = reminderService(dir,send);
  async function request(method,body) {
    const req = Readable.from([JSON.stringify(body)]);
    req.method = method; req.headers = {'content-type':'application/json',host:'localhost'};
    const res = { writeHead(code){ this.code = code; }, end(){} };
    await service.handle(req,res,'/api/reminders');
    return res.code;
  }
  const schedule = { token:crypto.randomUUID(), endpoint:'https://test.push.apple.com/example',time:'19:30', zone:'Europe/Stockholm',cadence:'daily',weekday:6,lastLogged:'' };
  assert.equal(await request('PUT',schedule),200);
  service = reminderService(dir,send);
  await service.tick(new Date('2030-01-01T18:28:00Z'));
  assert.equal(calls.length,0);
  await service.tick(new Date('2030-01-01T18:30:00Z'));
  await service.tick(new Date('2030-01-01T18:31:00Z'));
  assert.equal(calls.length,1);
  assert.match(calls[0].headers.Authorization,/^vapid t=/);
  assert.equal(await request('PUT',{...schedule,lastLogged:'2030-01-02'}),200);
  await service.tick(new Date('2030-01-02T18:30:30Z'));
  assert.equal(calls.length,1);
  await request('DELETE',schedule);
  await service.tick(new Date('2030-01-03T18:30:30Z'));
  assert.equal(calls.length,1);
});
