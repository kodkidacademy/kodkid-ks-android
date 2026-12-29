// Uji room, pemeriksa skor, dan lobi tanpa grafis maupun jaringan: beberapa pertandingan penuh dengan waktu dipercepat.
import assert from 'node:assert/strict';
import { Room } from '../shared/room.js';
import { periksa } from '../server/skor.js';
import { pesan, putus, roomCount } from '../server/lobi.js';

// ---------- room: 2 manusia + bot sampai selesai, skornya harus lolos pemeriksaan
let sah = 0; for (let g = 0; g < 6; g++) {
  let skor = null, t = 0; const terima = { A: [], B: [] }, a = { name: 'Andi', send: (o) => terima.A.push(o.t) }, b = { name: 'Budi', send: (o) => terima.B.push(o.t) };
  const r = new Room({ code: 'ABCD', onSkor: (m, rows) => { skor = { m, rows }; } }); assert.equal(r.add(a, 'polisi'), null); assert.equal(r.add(b, 'laba'), null); assert.equal(r.host, a);
  assert.notEqual(r.slots.findIndex((s) => s?.c === a) < 3, r.slots.findIndex((s) => s?.c === b) < 3, 'dua manusia harus beda tim'); assert.notEqual(r.slots.find((s) => s?.c === b).char, 'laba', 'karakter yang tidak ada tidak boleh dipilih');
  r.config({ time: 180, level: g % 3, rompi: false, lang: 'en', kiper: ['bakso', 'ngawur'] }); assert.deepEqual([r.cfg.rompi, r.cfg.lang, ...r.cfg.kiper], [false, 'en', 'bakso', 'acak']); r.setKiper(b, 0, 'petani'); assert.equal(r.cfg.kiper[0], 'bakso', 'tamu tidak boleh mengatur kiper lawan'); r.setKiper(b, 1, 'kost'); assert.equal(r.cfg.kiper[1], 'kost'); r.setKiper(a, 1, 'acak');
  r.start(); assert.equal(r.sim.f[6].char, 'bakso'); assert.equal(new Set(r.sim.f.slice(0, 6).map((f) => f.char)).has(r.sim.f[7].char), false, 'kiper acak tidak kembar dengan pemain'); assert.match(r.add({ name: 'Cici', send() {} }), /sedang berlangsung/); r.trySkip(a); assert.ok(terima.B.includes('skip')); r.trySkip(b); const t0 = r.last;
  while (r.sim && t < 1500) { t += 1 / 30; if (g === 1 && t > 60 && r.humans().length === 2) r.remove(b); r.input(a, { q: t, x: Math.sin(t), z: Math.cos(t / 3), r: 1, b: 0, h: 0, p: Math.random() < 0.03 ? ['a'] : [] }); r.tick(t0 + t * 1000); }
  assert.ok(skor, 'pertandingan selesai dan melapor skor'); assert.equal(terima.A.at(-1), 'room'); assert.ok(terima.A.includes('end'));
  const h = periksa(...[JSON.parse(JSON.stringify(skor.m)), JSON.parse(JSON.stringify(skor.rows))], new Map([['andi', 1], ['budi', 2]]), t * 1000); assert.ok(h, 'skor asli harus diterima: ' + JSON.stringify(skor.m)); assert.deepEqual(h.rows.map((q) => q.pid).filter(Boolean), g === 1 ? [1] : [1, 2]); sah++;
  // ---------- skor palsu ditolak
  const palsu = (f) => { const s = structuredClone(skor); f(s); return periksa(s.m, s.rows, new Map([['andi', 1]]), t * 1000); };
  assert.equal(palsu((s) => { s.m.sc = [900, 0]; }), null); assert.equal(palsu((s) => { s.m.duration = 9999; }), null); assert.equal(palsu((s) => { s.rows[0].gol = 500; }), null); assert.equal(palsu((s) => { s.rows[1].slot = 0; }), null); assert.equal(palsu((s) => s.rows.pop()), null); assert.equal(palsu((s) => { s.rows[0].char = '__proto__'; }), null);
  assert.equal(periksa(skor.m, skor.rows, new Map(), 3000), null, 'terlalu cepat selesai');
}
// ---------- nama kembar di satu room diberi nomor
{ const r = new Room({ code: 'ABCD' }), c = ['Budi', 'budi', 'Budi'].map((name) => ({ name, send() {} })); for (const q of c) assert.equal(r.add(q), null); assert.deepEqual(r.slots.filter(Boolean).map((s) => s.name).sort(), ['Budi', 'Budi 3', 'budi 2']); r.remove(c[0]); r.add(c[0]); assert.ok(r.slots.some((s) => s?.name === 'Budi')); }
// ---------- paket hilang: event tetap sampai tepat sekali
{ const semua = [], dapat = []; let n = 0; const c = { name: 'Andi', send: (o) => { if (o.t !== 's') return; o = JSON.parse(JSON.stringify(o)); semua.push(...o.e.map((e) => o.n + ':' + e[0])); if (o.n > 1 && o.n % 7 < 3) return; const l = n ? o.l.filter((q) => q[0] > n) : []; dapat.push(...l.flatMap(([k, e]) => e.map((q) => k + ':' + q[0])), ...o.e.map((e) => o.n + ':' + e[0])); n = o.n; } };
  const r = new Room(); r.add(c, 'bakso'); r.start(); const t0 = r.last; for (let i = 1; i < 30 * 90; i++) r.tick(t0 + i * 1000 / 30); const akhir = dapat.length; assert.ok(akhir > 50); assert.deepEqual(dapat, semua.slice(0, akhir)); assert.ok(semua.length - akhir < 12); }

// ---------- lobi
let seq = 0; const orang = (name) => { const c = { id: ++seq, name, token: 'tok-' + name, pid: seq * 10, room: null, kotak: [], say: (o) => c.kotak.push(o) }; return c; }, ambil = (c) => c.kotak.splice(0);
{ const h = orang('Host'), t = orang('Tamu'), x = orang('Lain'), simpan = []; pesan(h, { t: 'buka' }, null); const [{ code }] = ambil(h); assert.match(code, /^[A-Z0-9]{4}$/);
  pesan(t, { t: 'join', code: 'ZZZZ' }); assert.equal(ambil(t)[0].t, 'err'); pesan(t, { t: 'join', code: code.toLowerCase() }); assert.deepEqual(ambil(t), [{ t: 'masuk', code, host: h.id }]); assert.deepEqual(ambil(h), [{ t: 'tamu', id: t.id, name: 'Tamu' }]);
  pesan(h, { t: 'rtc', to: t.id, d: { sdp: 1 } }); assert.deepEqual(ambil(t), [{ t: 'rtc', from: h.id, d: { sdp: 1 } }]); pesan(t, { t: 'rtc', to: 999, d: { c: 1 } }); assert.equal(ambil(h)[0].from, t.id); pesan(x, { t: 'rtc', to: t.id, d: { c: 1 } }); assert.equal(ambil(t).length, 0, 'orang luar tidak bisa mengirim sinyal');
  pesan(h, { t: 'main' }); putus(h); pesan(x, { t: 'join', code }); assert.match(ambil(x)[0].msg, /terputus/); pesan(x, { t: 'buka', code }); assert.notEqual(ambil(x)[0].code, code, 'kode orang lain tidak bisa diambil alih');
  const h2 = orang('Host'); pesan(h2, { t: 'buka', code }); assert.equal(ambil(h2)[0].code, code, 'tuan rumah kembali ke room yang sama'); pesan(h2, { t: 'skor', m: {}, rows: [] }, (...a) => simpan.push(a)); assert.equal(simpan.length, 0);
  pesan(h2, { t: 'tolak', to: t.id, k: 'main' }); assert.equal(ambil(t)[0].t, 'tolak'); assert.equal(t.room, null); pesan(h2, { t: 'keluar' }); pesan(x, { t: 'keluar' }); assert.equal(roomCount(), 0); }
console.log(`room, skor, dan lobi: semua benar (${sah} pertandingan penuh)`); process.exit(0);
