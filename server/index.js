// Server Kunuha Street Soccer: file statis + WebSocket di satu port. Data pertandingan tidak lewat sini, lihat lobi.js.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PUB = path.join(ROOT, 'public');
if (fs.existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'));
const db = await import('./db.js'), { pesan, putus, keluar, roomCount } = await import('./lobi.js');
const PORT = +(process.env.PORT || 3002);
if (!fs.existsSync(path.join(PUB, 'game.js'))) { console.error('public/game.js belum ada. Jalankan: npm install && npm run build'); process.exit(1); }

const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream', '.png': 'image/png', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8' };
const cache = new Map();
function file(p) { // cache di memori, dibaca ulang bila file berubah
  const st = fs.statSync(p), c = cache.get(p); if (c && c.m === st.mtimeMs) return c; const raw = fs.readFileSync(p), ext = path.extname(p), o = { m: st.mtimeMs, raw, gz: ['.woff2', '.png', '.webp', '.mp3'].includes(ext) ? null : zlib.gzipSync(raw, { level: 7 }), type: TYPE[ext] || 'application/octet-stream', tag: `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"` }; cache.set(p, o); return o;
}
const server = http.createServer(async (q, a) => {
  try {
    const url = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (url === '/api/leaderboard') { const r = await db.leaderboard(); a.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }); return a.end(JSON.stringify(r)); }
    if (q.method !== 'GET' && q.method !== 'HEAD') { a.writeHead(405); return a.end(); }
    const p = path.normalize(path.join(PUB, url === '/' ? 'index.html' : url)); if (!p.startsWith(PUB + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { a.writeHead(404); return a.end('404'); }
    const f = file(p), h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }; if (q.headers['if-none-match'] === f.tag) { a.writeHead(304, h); return a.end(); }
    const gz = f.gz && /gzip/.test(q.headers['accept-encoding'] || ''); if (gz) h['content-encoding'] = 'gzip'; const body = gz ? f.gz : f.raw; h['content-length'] = body.length; a.writeHead(200, h); a.end(q.method === 'HEAD' ? undefined : body);
  } catch { a.writeHead(400); a.end(); }
});

const online = new Map(); let seq = 0; // token perangkat + nickname -> client (nama boleh kembar antar perangkat); seq = id klien untuk perkenalan antar perangkat
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16384 }); // SDP bisa beberapa KB
wss.on('connection', (ws) => {
  const say = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o)), c = { id: ++seq, ws, say, name: null, token: '', pid: null, room: null, n: 0, app: false, perangkat: '', medali: [], tamat: [] }; ws.alive = true; const err = (msg) => say({ t: 'err', msg });
  const rate = setInterval(() => { c.n = 0; }, 1000), lepas = (q) => { if (q.kunci && online.get(q.kunci) === q) online.delete(q.kunci); };
  ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {});
  ws.on('close', () => { clearInterval(rate); putus(c); lepas(c); });
  ws.on('message', async (d, bin) => {
    if (++c.n > 80 || bin) return; let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t !== 'hello') return c.name ? pesan(c, m, db.saveMatch, db.beriMedali, db.beriTamat) : err('Isi nama dulu.');
    const name = String(m.name || '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12); if (name.length < 2) return err('Nama minimal 2 huruf.'); const token = String(m.token || '').slice(0, 60), key = token ? `${token}|${name.toLowerCase()}` : null, old = key && online.get(key);
    if (old && old !== c) { putus(old); old.ws.close(4001, 'ganti'); } // perangkat yang sama tersambung lagi: sambungan lamanya diganti
    if (c.name && c.name !== name) { keluar(c); lepas(c); } c.name = name; c.token = token; c.kunci = key; if (key) online.set(key, c); c.pid = null; c.medali = []; c.tamat = []; c.app = m.app === true && !!token; c.perangkat = createHash('sha256').update(token).digest('hex');
    const p = await db.login(name), md = p && c.app ? await db.medali(p.id, c.perangkat) : [], tm = p && c.app ? await db.tamat(p.id, c.perangkat) : []; if (c.name !== name) return; c.pid = p?.id ?? null; c.medali = md; c.tamat = tm ?? []; say({ t: 'me', id: c.id, name, medali: md, tamat: tm, stats: p && { wins: p.wins, losses: p.losses, goals: p.goals } });
  });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 10000).unref();

await db.connect();
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} sudah dipakai. Ubah PORT di file .env lalu jalankan lagi.` : e); process.exit(1); });
server.listen(PORT, () => {
  console.log(`\n  KUNUHA STREET SOCCER\n  Di PC ini  : http://localhost:${PORT}`);
  try { for (const [n, l] of Object.entries(os.networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal) console.log(`  Satu WiFi  : http://${i.address}:${PORT}   (${n})`); } catch { /* sebagian hosting menutup daftar jaringan */ } console.log('');
});
export { roomCount };
