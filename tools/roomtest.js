// Uji room, pemeriksa skor, dan lobi tanpa grafis maupun jaringan: beberapa pertandingan penuh dengan waktu dipercepat.
import assert from 'node:assert/strict';
import { Room } from '../shared/room.js';
import { periksa } from '../server/skor.js';
import { pesan, putus, roomCount } from '../server/lobi.js';
import { LEVEL, BIASA, VENUE } from '../shared/petualangan.js';
import { CHAR } from '../shared/characters.js';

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
// ---------- Adventure: lawan & venue sesuai level, berhenti tepat saat target gol tercapai, dan jurus bos keluar
const tualang = {}; for (const [i, l] of LEVEL.entries()) if (l) {
  const q = (tualang[i + 1] = { menang: 0, main: 0, detik: 0, jurus: 0, ricuh: 0, rusuh: 0, kena: 0, padam: 0 }); for (let g = 0; g < 12 || (g < 40 && !(q.jurus && q.kena && q.rusuh)); g++) { // jurus RUSUH bisa kebetulan tidak keluar dalam 12 pertandingan: tambah sampai terlihat
    const c = { name: 'Andi', send: (o) => { if (o.t === 's' && o.gl) q.padam++; if (o.t === 's') for (const e of o.e) { if (e[0] === 'spesial' && e[1] === 3) q.jurus++; if (e[0] === 'ricuh') q.ricuh++; if (['panci', 'sah', 'berkas', 'kawal'].includes(e[0]) || (e[0] === 'motor' && e[2] === 2)) q.rusuh++; if (['kenyang', 'warga', 'rapat'].includes(e[0]) || (['lori', 'presiden'].includes(l.bos) && e[0] === 'siapsuper' && e[1] === 3 && e[2] > 0)) q.kena++; } } }, r = new Room({ onSkor: (m, rows) => { skor = { m, rows }; } }); let skor = null; assert.equal(r.petualangan(i + 1), true); assert.equal(r.add(c, 'tentara'), null); assert.ok(r.slots.findIndex((s) => s?.c === c) < 3, 'pemain selalu di tim merah'); r.start(); const S = r.sim; assert.deepEqual(S.sc, l.modal ?? [0, 0], 'skor awal sesuai aturan level');
    assert.deepEqual(S.f.slice(3, 6).map((f) => f.char), [l.bos, ...l.kawal]); { const b = CHAR[l.bos]; assert.deepEqual([S.f[3].c.power, S.f[3].c.speed, S.f[3].max], [b.power, b.speed, b.hp], 'bos memakai kekuatan penuh'); } assert.equal(S.f[7].char, l.kiper); assert.ok(!S.f.slice(0, 3).some((f) => f.char === l.bos)); S.f[r.slots.findIndex((s) => s?.c === c)].bot = true;
    let t = 0, puncak = 0; const t0 = r.last; while (r.sim && t < 1500) { t += 1 / 30; r.tick(t0 + t * 1000); puncak = Math.max(puncak, ...S.sc); }
    assert.ok(!r.sim, 'Adventure harus selesai'); { const B = (o = skor, lv = i + 1) => periksa(JSON.parse(JSON.stringify(o.m)), JSON.parse(JSON.stringify(o.rows)), new Map([['andi', 1]]), t * 1000, lv); assert.ok(B(), 'skor level diterima: ' + JSON.stringify(skor.m)); const p = structuredClone(skor); p.rows[3].char = 'kost'; assert.equal(B(p), null, 'level tanpa bosnya ditolak'); const q = structuredClone(skor); q.m.duration = 15; assert.equal(B(q), null, 'level selesai terlalu cepat ditolak'); } if (l.target) assert.ok(puncak <= l.target, 'berhenti di target gol'); q.main++; q.menang += S.sc[0] > S.sc[1]; q.detik += t; } q.detik = Math.round(q.detik / q.main); assert.ok(q.jurus > 0 && q.kena > 0 && q.rusuh > 0, 'kedua jurus bos keluar'); if (l.ributan) assert.equal(q.ricuh, q.main * l.ributan, 'jumlah RUSUH sesuai aturan level'); assert.equal(q.padam > 0, !!l.gelap, 'listrik hanya padam di level yang aturannya begitu');
}
{ // karakter terkuat diratakan kalau dipakai pemain, tetap penuh sebagai bos level
  for (const kuat of ['menteri', 'presiden']) for (const code of ['ABCD', null]) { const r = new Room({ code }); r.add({ name: 'Andi', tamat: [4, 5], send() {} }, kuat); r.start(); const f = r.sim.f.find((q) => q.char === kuat), c = CHAR[kuat], s = c.setara; assert.deepEqual([f.c.power, f.c.speed, f.max], [s.power, s.speed, s.hp]); assert.ok(f.c.body && f.c.moves); }
  { const r = new Room(); r.petualangan(5); r.add({ name: 'Andi', tamat: [5], send() {} }, 'presiden'); r.start(); const A = r.sim.f.filter((q) => q.char === 'presiden'), c = CHAR.presiden; assert.deepEqual(A.map((f) => f.max), [c.setara.hp, c.hp], 'di level 5 pemain disetarakan, bosnya tetap penuh'); } }
{ const r = new Room({ code: 'ABCD' }); assert.equal(r.petualangan(1), false, 'Adventure tidak bisa di room bersama'); const s = new Room(); assert.equal(s.petualangan(99), false); assert.ok(!BIASA.some((c) => c.rahasia) && !VENUE.some((a) => LEVEL.some((l) => l?.arena === a[0]))); }
// ---------- nama kembar di satu room diberi nomor
{ const r = new Room({ code: 'ABCD' }), c = ['Budi', 'budi', 'Budi'].map((name) => ({ name, send() {} })); for (const q of c) assert.equal(r.add(q), null); assert.deepEqual(r.slots.filter(Boolean).map((s) => s.name).sort(), ['Budi', 'Budi 3', 'budi 2']); r.remove(c[0]); r.add(c[0]); assert.ok(r.slots.some((s) => s?.name === 'Budi')); }
// ---------- paket hilang: event tetap sampai tepat sekali
{ const semua = [], dapat = []; let n = 0; const c = { name: 'Andi', send: (o) => { if (o.t !== 's') return; o = JSON.parse(JSON.stringify(o)); semua.push(...o.e.map((e) => o.n + ':' + e[0])); if (o.n > 1 && o.n % 7 < 3) return; const l = n ? o.l.filter((q) => q[0] > n) : []; dapat.push(...l.flatMap(([k, e]) => e.map((q) => k + ':' + q[0])), ...o.e.map((e) => o.n + ':' + e[0])); n = o.n; } };
  const r = new Room(); r.add(c, 'bakso'); r.start(); const t0 = r.last; for (let i = 1; i < 30 * 90; i++) r.tick(t0 + i * 1000 / 30); const akhir = dapat.length; assert.ok(akhir > 50); assert.deepEqual(dapat, semua.slice(0, akhir)); assert.ok(semua.length - akhir < 12); }

// ---------- lobi
let seq = 0; const orang = (name) => { const c = { id: ++seq, name, token: 'tok-' + name, pid: seq * 10, room: null, kotak: [], say: (o) => c.kotak.push(o) }; return c; }, ambil = (c) => c.kotak.splice(0);
{ const h = orang('Host'), t = orang('Tamu'), x = orang('Lain'), simpan = []; t.medali = [2]; pesan(h, { t: 'buka' }, null); const [{ code }] = ambil(h); assert.match(code, /^[A-Z0-9]{4}$/);
  pesan(t, { t: 'join', code: 'ZZZZ' }); assert.equal(ambil(t)[0].t, 'err'); pesan(t, { t: 'join', code: code.toLowerCase() }); assert.deepEqual(ambil(t), [{ t: 'masuk', code, host: h.id }]); assert.deepEqual(ambil(h), [{ t: 'tamu', id: t.id, name: 'Tamu', medali: [2], tamat: [] }]);
  pesan(h, { t: 'rtc', to: t.id, d: { sdp: 1 } }); assert.deepEqual(ambil(t), [{ t: 'rtc', from: h.id, d: { sdp: 1 } }]); pesan(t, { t: 'rtc', to: 999, d: { c: 1 } }); assert.equal(ambil(h)[0].from, t.id); pesan(x, { t: 'rtc', to: t.id, d: { c: 1 } }); assert.equal(ambil(t).length, 0, 'orang luar tidak bisa mengirim sinyal');
  pesan(h, { t: 'main' }); putus(h); pesan(x, { t: 'join', code }); assert.match(ambil(x)[0].msg, /terputus/); pesan(x, { t: 'buka', code }); assert.notEqual(ambil(x)[0].code, code, 'kode orang lain tidak bisa diambil alih');
  const h2 = orang('Host'); pesan(h2, { t: 'buka', code }); assert.equal(ambil(h2)[0].code, code, 'tuan rumah kembali ke room yang sama'); pesan(h2, { t: 'skor', m: {}, rows: [] }, (...a) => simpan.push(a)); assert.equal(simpan.length, 0);
  pesan(h2, { t: 'tolak', to: t.id, k: 'main' }); assert.equal(ambil(t)[0].t, 'tolak'); assert.equal(t.room, null); pesan(h2, { t: 'keluar' }); pesan(x, { t: 'keluar' }); assert.equal(roomCount(), 0); }
// ---------- karakter dan venue rahasia hanya untuk yang sudah memenangkan levelnya
{ const r = new Room({ code: 'ABCD', tamat: () => [2] }), a = { name: 'Andi', tamat: [2], send() {} }, b = { name: 'Budi', send() {} }, k = (c) => r.slots.find((s) => s?.c === c).char; r.add(a, 'lori'); r.add(b, 'presiden'); assert.equal(k(a), 'lori'); assert.ok(!CHAR[k(b)].rahasia, 'karakter terkunci diganti karakter biasa');
  r.setChar(a, 'kades'); r.setChar(b, 'lori'); assert.equal(k(a), 'lori'); assert.ok(!CHAR[k(b)].rahasia); r.config({ arena: 'istana' }); assert.equal(r.cfg.arena, 'gedung'); r.config({ arena: 'parkiran', kiper: ['lori', 'koki'] }); assert.deepEqual([r.cfg.arena, ...r.cfg.kiper], ['parkiran', 'lori', 'acak']); r.setKiper(b, 1, 'lori'); assert.equal(r.cfg.kiper[1], 'acak'); }
// ---------- kemenangan level: hanya dari aplikasi, berurutan, dan benar-benar menang
{ const jam = Date.now; try {
  const coba = async ({ app = true, lv = 1, punya = [], room = false, kalah = false } = {}) => {
    const c = orang('Medi'), beri = []; Object.assign(c, { app, perangkat: 'p', tamat: punya }); if (room) pesan(c, { t: 'buka' }); pesan(c, { t: 'main', lv }); Date.now = () => jam() + 400e3; ambil(c); const L = LEVEL[lv - 1] ?? LEVEL[0];
    const rows = Array.from({ length: 8 }, (_, i) => ({ slot: i, name: i ? 'B' + i : 'Medi', bot: i > 0, gk: i > 5, char: i === 3 ? L.bos : 'polisi', team: i < 6 ? +(i > 2) : i - 6, gol: 0, assist: 0, tepis: 0, rebut: 0, gaya: 0, dmg: 0 }));
    await pesan(c, { t: 'skor', m: { endless: false, how: 'WAKTU HABIS', duration: 300, sc: kalah ? [1, 2] : [2, 1], rusuh: 0 }, rows }, null, () => { throw new Error('level tidak memberi medali'); }, async (...a) => { beri.push(a); return { baru: true, tamat: [...punya, a[2]] }; }); Date.now = jam; if (room) pesan(c, { t: 'keluar' }); return [beri, ambil(c), c]; };
  for (const [lv, punya] of [[1, []], [3, [1, 2]], [5, [1, 2, 3, 4]]]) { const [b, k, c] = await coba({ lv, punya }); assert.deepEqual(b, [[c.pid, 'p', lv]]); assert.deepEqual(k, [{ t: 'tamat', lv, baru: true, tamat: [...punya, lv] }]); assert.deepEqual(c.tamat, [...punya, lv]); }
  for (const o of [{ app: false }, { lv: 2 }, { lv: 5, punya: [1, 2] }, { lv: 9 }, { lv: 1.5 }, { room: true }, { kalah: true }]) { const [b, k] = await coba(o); assert.equal(b.length, 0, JSON.stringify(o)); assert.ok(!k.some((q) => q.t === 'tamat')); }
} finally { Date.now = jam; } }
// ---------- medali: hanya menang Lawan Bot dari aplikasi
{ const jam = Date.now; try {
  const coba = async ({ app = true, bot = 2, room = false, endless = false, kalah = false } = {}) => {
    const c = orang('Medi'), beri = [], simpan = []; Object.assign(c, { app, perangkat: 'p' }); if (room) pesan(c, { t: 'buka' }); pesan(c, { t: 'main', bot }); Date.now = () => jam() + 400e3; ambil(c);
    const rows = Array.from({ length: 8 }, (_, i) => ({ slot: i, name: i ? 'B' + i : 'Medi', bot: i > 0, gk: i > 5, char: 'polisi', team: i < 6 ? +(i > 2) : i - 6, gol: 0, assist: 0, tepis: 0, rebut: 0, gaya: 0, dmg: 0 }));
    await pesan(c, { t: 'skor', m: { endless, how: 'WAKTU HABIS', duration: 200, sc: kalah ? [0, 1] : [1, 0], rusuh: 0 }, rows }, (...a) => simpan.push(a), async (...a) => { beri.push(a); return { baru: true, medali: [a[2]] }; }); Date.now = jam; if (room) pesan(c, { t: 'keluar' }); assert.equal(simpan.length, 1); return [beri, ambil(c), c]; };
  for (const bot of [0, 1, 2]) { const [b, k, c] = await coba({ bot }); assert.deepEqual(b, [[c.pid, 'p', bot]]); assert.deepEqual(k, [{ t: 'medali', level: bot, baru: true, medali: [bot] }]); assert.deepEqual(c.medali, [bot]); }
  for (const o of [{ app: false }, { bot: 9 }, { bot: undefined, room: true }, { room: true }, { endless: true }, { kalah: true }]) { const [b, k] = await coba(o); assert.equal(b.length, 0, JSON.stringify(o)); assert.ok(!k.some((q) => q.t === 'medali')); }
} finally { Date.now = jam; }
  const kotak = [], r = new Room({ code: 'ABCD' }); r.add({ name: 'A', medali: [2, 0, 7, 'x'], send: (o) => kotak.push(o) }); r.add({ name: 'B', send() {} }); assert.deepEqual(kotak.at(-1).slots.filter(Boolean).map((s) => s.medali), [[0, 2], []]); r.start(); assert.deepEqual(kotak.find((o) => o.t === 'go').players.map((p) => p.medali.length), [2, 0, 0, 0, 0, 0, 0, 0]); }
console.log(`room, skor, dan lobi: semua benar (${sah} pertandingan penuh)`); console.log('Adventure (semua bot):', JSON.stringify(tualang)); process.exit(0);
