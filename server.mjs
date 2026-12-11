import http from 'node:http';
import { reminderService } from './reminders.mjs';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./public/', import.meta.url));
const portArg = process.argv.indexOf('--port');
const port = Number(process.env.PORT || (portArg >= 0 && process.argv[portArg + 1]) || 5173);
const host = process.env.HOST || '127.0.0.1';
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const reminders = reminderService(process.env.ARCHE_DATA_DIR || fileURLToPath(new URL('./.arche/', import.meta.url)));
setInterval(() => reminders.tick().catch(() => console.error('Reminder scheduler storage is unavailable.')), 30000).unref();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith('/api/')) return await reminders.handle(req, res, pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root)) throw new Error('Invalid path');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('File not found');
  }
});
server.listen(port, host, () => console.log('Arche is running at http://' + host + ':' + port));
