// Uji kaki: menjalankan Fighter asli (tanpa grafis) pada putar balik mendadak, semua klip, dan pertandingan bot,
// lalu menghitung frame dengan kaki yang mustahil secara anatomi. Jalankan: node tools/kakitest.js [laga] [--rinci]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), rinci = process.argv.includes('--rinci'), LAGA = +(process.argv[2] || 2) || 2;
// ambang (derajat / meter); minta = arah telapak yang diminta gerakan terhadap panggul saat berdiri
const BATAS = { puntir: 62, gulir: 45, dorsi: 48, plantar: 85, silang: 0.16, tembus: 0.045, sentak: 38, lutut: 60, minta: 80 };
globalThis.fetch = async (u) => { const b = fs.readFileSync(path.join(ROOT, 'public', u)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const BAGIAN = process.env.KAKI_BAGIAN, bagian = (n) => !BAGIAN || BAGIAN === n, out = process.env.KAKI_BUNDEL || path.join(ROOT, `node_modules/.cache-kakitest-${process.pid}.mjs`);
if (!BAGIAN) await bundel();
async function bundel() { const src = `export * from './client/fighter.js'; export { loadGeom, Body } from './client/body.js'; export { J } from './shared/rig.js'; export { Match } from './shared/match.js'; export { botThink } from './shared/bot.js'; export { CHARS } from './shared/characters.js'; export * as M from './shared/m3.js';`;
await build({ stdin: { contents: src, resolveDir: ROOT }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', plugins: [{ name: 'tanpa-babylon', setup(b) { // badan digantikan solver saja
  b.onResolve({ filter: /bjs\.js$/ }, () => ({ path: 'bjs', namespace: 'palsu' })); b.onLoad({ filter: /.*/, namespace: 'palsu' }, () => ({ contents: ['Mesh', 'SubMesh', 'VertexData', 'Skeleton', 'Bone', 'Matrix', 'Quaternion', 'Vector3', 'PBRMaterial', 'MultiMaterial', 'Texture', 'DynamicTexture', 'Color3'].map((n) => `export class ${n} { constructor(){ return new Proxy(this, { get: (t, k) => k in t ? t[k] : t[k] = palsu() }); } }`).join('\n') + `
    const palsu = () => { const f = function () {}; return new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'x' || k === 'y' || k === 'z' || k === 'w' ? 0 : k === 'length' ? 0 : palsu(), apply: () => palsu(), construct: () => palsu(), set: () => true }); };
    for (const C of [Matrix, Vector3, Texture, Color3]) for (const n of ['Compose', 'One', 'White', 'Black']) C[n] = () => palsu();
    ` })); } }] }); }
if (!BAGIAN) { // induk: tiap skenario berjalan di proses sendiri, lalu hasilnya digabung
  const antre = [...[45, 90, 135, 180].map((a) => 'belok' + a), 'jaga', ...Array.from({ length: LAGA }, (_, g) => 'laga' + g)].reverse(), H = {}; let gagal = 0;
  const satu = (n) => new Promise((r) => { const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2), { env: { ...process.env, KAKI_BAGIAN: n, KAKI_BUNDEL: out } }); c.on('message', (m) => { for (const k in m) { const a = (H[k] ??= {}); for (const q in m[k]) a[q] = q === 'dekat' ? Math.min(a[q] ?? 9, m[k][q]) : q.endsWith('^') ? Math.max(a[q] ?? 0, m[k][q]) : (a[q] || 0) + m[k][q]; } }); c.on('exit', (k) => { if (k) gagal++; r(); }); });
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, os.availableParallelism() - 2)) }, async () => { while (antre.length) await satu(antre.pop()); })); fs.rmSync(out); laporan(H); if (gagal) { console.log('GAGAL: ada bagian uji yang berhenti dengan galat'); process.exit(1); } process.exit();
}
const { Fighter, loadGeom, J, Match, botThink, CHARS, M } = await import('file:///' + out.replace(/\\/g, '/')); 
const { qrot, qinv, qmul, sub, dot, len, angDiff } = M, R2D = 180 / Math.PI;

class Obj { constructor() { const v = () => ({ x: 0, y: 0, z: 0, w: 1, set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; } }); this.position = v(); this.rotationQuaternion = v(); this.scaling = v(); } setEnabled() {} dispose() {} }
const props = { make: () => new Obj() }, geo = {}; for (const c of CHARS) geo[c.id] = await loadGeom(c.id);
const buat = (id) => { const f = new Fighter(null, id, geo[id], props), m = new Obj(); f.mesh = f.body.mesh = m; f.visible = true; f.setVisible = () => {}; return f; };

// ukuran per kaki. puntir: telapak terhadap betis; tekuk: pergelangan; silang: telapak di sisi seberang (terhadap panggul); sentak: arah betis per frame
const segjarak = (a, b, c, d) => { let m = 9; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const p = a.map((v, k) => v + (b[k] - v) * i / 8), q = c.map((v, k) => v + (d[k] - v) * j / 8); m = Math.min(m, len(sub(p, q))); } return m; };
const hasil = {};
function periksa(f, label, lalu) {
  if (lalu.tp !== f.row[11]) { lalu.tp = f.row[11]; lalu.k = null; } // baru dipindahkan: lompatan pose memang disengaja
  const { wp, wq, lq } = f.body.sol, H = wq[0], h = (hasil[label] ??= { n: 0, buruk: 0 }); h.n++; const kini = {}; let ada = false; const catat = (k, v, bad) => { h[k + '^'] = Math.max(h[k + '^'] ?? 0, v); if (bad) { h[k] = (h[k] || 0) + 1; ada = true; } };
  for (const S of ['R', 'L']) {
    const x = S === 'R' ? 1 : -1, th = J['thigh' + S], sh = J['shin' + S], fo = J['foot' + S], q = lq[fo], fw = qrot(q, [0, 0, 1]), up = qrot(q, [0, 1, 0]);
    const puntir = Math.abs(Math.atan2(fw[0], Math.hypot(fw[2], fw[1])) * R2D) + (up[1] < 0 && fw[2] < 0 ? 180 : 0) || 0, yw = 2 * Math.atan2(Math.abs(q[1]), Math.abs(q[3])) * R2D, pit = Math.atan2(-fw[1], Math.hypot(fw[0], fw[2])) * R2D, gul = Math.abs(Math.atan2(up[0], up[1]) * R2D);
    const lok = qrot(qinv(H), sub(wp[fo], wp[0])), pole = qrot(wq[th], [0, 0, 1]), dir = qrot(wq[sh], [0, -1, 0]), kn = qrot(qinv(H), pole);
    catat('puntir', yw, yw > BATAS.puntir); catat('plantar', pit, pit > BATAS.plantar); catat('dorsi', -pit, -pit > BATAS.dorsi);
    catat('silang', -lok[0] * x, -lok[0] * x > BATAS.silang); const out = Math.abs(Math.atan2(kn[0], Math.hypot(kn[2], kn[1])) * R2D); catat('lutut', out, out > BATAS.lutut);
    kini[S] = [qrot(f.body.q, dir), qrot(f.body.q, pole), wq[fo] && qmul(f.body.q, wq[fo])]; if (lalu.k) { const s = Math.max(Math.acos(Math.min(1, dot(kini[S][0], lalu.k[S][0]))), Math.acos(Math.min(1, dot(kini[S][1], lalu.k[S][1])))) * R2D; catat('sentak', s, s > BATAS.sentak); }
  }
  if (f.v[1] > 0.6) for (const [o, x] of [[33, 1], [39, -1]]) { const m = Math.abs(angDiff(f.v[o] * x / R2D, f.v[4] / R2D)) * R2D; catat('minta', m, m > BATAS.minta); }
  const t = segjarak(wp[J.shinR], wp[J.footR], wp[J.shinL], wp[J.footL]); h.dekat = Math.min(h.dekat ?? 9, t); if (t < BATAS.tembus) { h.tembus = (h.tembus || 0) + 1; ada = true; }
  if (ada) h.buruk++; lalu.k = kini;
}
const row = (x, z, yaw, vx, vz, st = 'free', t = 0, mv = '', sq = 0) => [x, 0, z, yaw, vx, vz, st, t, mv, -1, sq, 0, 100, 100, 0, 0, 'u', 1, 4, 0, 0, 0, 0, 0, 0];
const W = { near: () => null, fight: () => false, siap: () => true, byIndex: () => null, item: () => null, itemType: () => null };
const FPS = 1 / 60;

// 1. pemain ditekan ke arah baru mendadak (rumus gerak sama dengan k_free di shared/match.js)
for (const sudut of [45, 90, 135, 180]) if (bagian('belok' + sudut)) for (const c of CHARS) for (const laju of [3.4, 5.1]) for (const jeda of [0.18, 0.35, 0.8]) {
  const f = buat(c.id), lalu = {}; let x = 0, z = 0, vx = 0, vz = 0, yaw = 0, arah = 0, t = 0, T = 0, r = null, age = 0, tik = 0;
  for (; T < 5; T += FPS) { tik += FPS; age += FPS; if (tik >= 1 / 30) { tik -= 1 / 30; const h = 1 / 30; t += h; if (t > jeda) { t = 0; arah += sudut / R2D * (Math.floor(T * 3) % 2 && sudut !== 180 ? -1 : 1); }
      const k = 1 - Math.exp(-(laju > 4 ? 6.5 : 9) * h); vx += (Math.sin(arah) * laju - vx) * k; vz += (Math.cos(arah) * laju - vz) * k; yaw += Math.max(-11 * h, Math.min(11 * h, angDiff(arah, yaw))); x += vx * h; z += vz * h; r = row(x, z, yaw, vx, vz); f.feed(r, 0); }
    if (r) { f.update(FPS, W); if (T > 0.5) periksa(f, 'belok ' + sudut, lalu); } }
}
// 2. jalan menyamping & mundur sambil menghadap bola (jaga), dan berputar di tempat
if (bagian('jaga')) for (const c of CHARS) for (const [n, w, v, putar] of [['samping', Math.PI / 2, 2.3, 0], ['mundur', Math.PI, 2.3, 0], ['serong', 2.3, 2.3, 0], ['putar di tempat', 0, 0, 5]]) for (const sisi of [1, -1]) {
  const f = buat(c.id), lalu = {}; let x = 0, z = 0, yaw = 0; for (let T = 0; T < 4; T += FPS) { const s = sisi * (Math.floor(T / 1.2) % 2 ? -1 : 1), vx = Math.sin(w * s + yaw) * v, vz = Math.cos(w * s + yaw) * v; x += vx * FPS; z += vz * FPS; if (Math.floor(T * 1.5) % 2) yaw += s * putar * FPS; f.feed(row(x, z, yaw, vx, vz), 0); f.update(FPS, W); if (T > 0.5) periksa(f, n, lalu); }
}
// 3. pertandingan bot sungguhan: semua state, termasuk RUSUH
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
for (let g = 0; g < LAGA; g++) if (bagian('laga' + g)) {
  const rnd = rng(g + 1), pool = CHARS.map((c, i) => CHARS[(i + g * 8) % CHARS.length].id), S = new Match({ time: 300, level: 1, rnd, players: pool.slice(0, 6).map((c, i) => ({ char: c, name: 'B' + i, bot: true, level: 1 })), keepers: [pool[6], pool[7]] });
  const F = S.f.map((q, i) => { const f = buat(q.char); f.idx = i; f.kiper = q.gk; return f; }), L = F.map(() => ({})); let snap;
  const D = { ...W, fight: () => snap.ph === 'fight', siap: (f) => ['main', 'siap'].includes(snap.ph) && Math.hypot(f.x - snap.b[0], f.z - snap.b[2]) < 7, near: () => null, byIndex: (i) => F[i] };
  for (let t = 0; t < 420 && S.phase !== 'end'; t += 1 / 30) { for (const f of S.f) if (f.bot) botThink(S, f, 1 / 30); S.step(1 / 30); snap = S.snapshot(); S.ev.length = 0; snap.f.forEach((r, i) => F[i].feed(r, 0)); for (let k = 0; k < 2; k++) F.forEach((f, i) => { f.update(FPS, D); if (snap.f[i][6] !== 'keluar') periksa(f, `${snap.ph === 'fight' ? 'rusuh' : 'laga'} ${f.st}${['free', 'hit', 'down', 'getup'].includes(f.st) ? '' : ' ' + f.mv}`, L[i]); }); }
}
process.send(hasil, () => process.exit(0));
function laporan(hasil) { let tot = 0, bad = 0; const baris = Object.entries(hasil).map(([k, h]) => { tot += h.n; bad += h.buruk; return [k, h]; }).sort((a, b) => b[1].buruk - a[1].buruk);
for (const [k, h] of baris) if (rinci || h.buruk) console.log(k.padEnd(26), String(h.buruk).padStart(6) + '/' + h.n, ((h.buruk / h.n) * 100).toFixed(1).padStart(5) + '%', Object.keys(BATAS).filter((q) => h[q]).map((q) => `${q}:${h[q]}${h[q + '^'] ? `(maks ${h[q + '^'].toFixed(q === 'silang' ? 2 : 0)})` : ''}`).join(' '));
console.log('frame', tot, '| kaki tidak wajar', bad, ((bad / tot) * 100).toFixed(2) + '%');
  const belok = Object.entries(hasil).filter(([k]) => k.startsWith('belok')).reduce((a, [, h]) => a + h.buruk, 0); if (bad / tot > 0.015 || belok > 100) { console.log('GAGAL: kaki bengkok melebihi batas'); process.exitCode = 1; } }
