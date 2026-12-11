import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import './public/reminder-clock.js';

const { localClock, due } = globalThis.ArcheReminderClock;
const reject = message => { throw new Error(message); };
const encoded = value => Buffer.from(JSON.stringify(value)).toString('base64url');

function normalize(input) {
  const url = new URL(input.endpoint);
  const allowed = ['fcm.googleapis.com','push.apple.com','push.services.mozilla.com','notify.windows.com'];
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || !allowed.some(host => url.hostname === host || url.hostname.endsWith('.' + host))) reject('Unsupported push provider.');
  if (!['daily','weekly'].includes(input.cadence) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time) || !Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) reject('Invalid reminder schedule.');
  if (typeof input.zone !== 'string' || input.zone.length > 100) reject('Invalid time zone.');
  localClock(new Date(), input.zone);
  if (input.lastLogged !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(input.lastLogged)) reject('Invalid last log date.');
  return { endpoint: url.href, cadence: input.cadence, weekday: input.weekday, time: input.time, zone: input.zone, lastLogged: input.lastLogged };
}

export function reminderService(directory, transport = fetch) {
  let state, running = false;
  const credentials = new Map();
  function authorization(audience) {
    const now = Math.floor(Date.now() / 1000);
    const cached = credentials.get(audience);
    if (cached && cached.refreshAt > now) return cached.value;
    const claims = { aud: audience, exp: now + 12 * 3600 };
    if (process.env.VAPID_SUBJECT) claims.sub = process.env.VAPID_SUBJECT;
    const jwt = encoded({ typ:'JWT', alg:'ES256' }) + '.' + encoded(claims);
    const sig = sign('sha256',Buffer.from(jwt),{ key: state.privateKey, dsaEncoding:'ieee-p1363' }).toString('base64url');
    const value = 'vapid t=' + jwt + '.' + sig + ', k=' + state.key;
    credentials.set(audience, { value, refreshAt:now + 6 * 3600 });
    return value;
  }
  const file = join(directory, 'reminders.json');
  function commit(next) {
    writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
    renameSync(file + '.tmp', file);
    state = next;
  }
  function open() {
    if (state) return;
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    try { state = JSON.parse(readFileSync(file, 'utf8')); }
    catch (e) {
      if (e.code !== 'ENOENT') throw e;
      const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      const { x, y } = publicKey.export({ format: 'jwk' });
      const key = Buffer.concat([Buffer.from([4]), Buffer.from(x,'base64url'), Buffer.from(y,'base64url')]).toString('base64url');
      commit({ key, privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }), schedules: {} });
    }
  }
  function save(id, record) {
    const schedules = { ...state.schedules };
    if (record) schedules[id] = record; else delete schedules[id];
    commit({ ...state, schedules });
  }
  async function handle(req, res, pathname) {
    const reply = (status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
    try {
      if (pathname === '/api/reminders/key' && req.method === 'GET') { open(); return reply(200,{ key: state.key }); }
      if (pathname !== '/api/reminders' || !['PUT','DELETE'].includes(req.method)) return reply(404,{});
      if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return reply(403,{});
      if (req.headers['content-type'] !== 'application/json') return reply(415,{});
      let body = '';
      for await (const part of req) { body += part; if (body.length > 8192) return reply(413,{}); }
      const input = JSON.parse(body);
      if (!/^[\da-f-]{36}$/.test(input.token)) reject('Invalid device key.');
      const id = createHash('sha256').update(input.token).digest('hex');
      open();
      if (req.method === 'DELETE') { if (state.schedules[id]) save(id,null); return reply(200,{}); }
      const record = normalize(input);
      const old = state.schedules[id];
      if (Object.entries(state.schedules).some(([k,r]) => k !== id && r.endpoint === record.endpoint)) return reply(409,{error:'This subscription belongs to another device setting.'});
      const clock = localClock(new Date(), record.zone);
      const rescheduled = !old || ['time','cadence','weekday','zone'].some(k => old[k] !== record[k]);
      const lastSent = rescheduled && clock.time > record.time ? clock.date : old?.lastSent || '';
      save(id, { ...record, lastSent });
      reply(200,{});
    } catch (e) {
      reply(400,{ error: e.code ? 'Reminder storage is unavailable.' : 'Invalid reminder request.' });
    }
  }
  async function tick(now = new Date()) {
    if (running) return;
    running = true;
    try {
      if (!state) {
        try { readFileSync(file, { flag: 'r' }); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
        open();
      }
      for (const [id, record] of Object.entries(state.schedules)) {
        if (state.schedules[id] !== record || !due(record, now)) continue;
        const aud = new URL(record.endpoint).origin;
        try {
          const response = await transport(record.endpoint, { method: 'POST', redirect:'error', signal: AbortSignal.timeout(10000), headers: { Authorization: authorization(aud), TTL:'300', Urgency:'normal', 'Content-Length':'0' } });
          await response.body?.cancel();
          if (state.schedules[id] !== record) continue;
          if ([404,410].includes(response.status)) save(id,null);
          else if (response.ok) save(id, { ...record, lastSent: localClock(now, record.zone).date });
        } catch { /* Retry at the next scheduler tick. */ }
      }
    } finally { running = false; }
  }
  return { handle, tick };
}
