// Room: 6 slot (0-2 merah, 3-5 biru) + menjalankan simulasi pertandingan. Kiper selalu bot; karakternya dipilih pemain atau diundi.
// Berjalan di perangkat tuan rumah, bukan di server. Klien c: { name, char, medali, tamat, send(objek) }; tamat = level Tantangan Pejabat yang sudah dimenangkan, pembuka karakter dan venue rahasia.
import { Match } from './match.js';
import { botThink } from './bot.js';
import { CHAR } from './characters.js';
import { TICK, ARENAS } from './moves.js';
import { BIASA, VENUE, LEVEL, bolehKarakter, bolehVenue } from './petualangan.js';

export const SLOTS = 6, PENUH = `Room sudah penuh (${SLOTS} pemain).`, MAIN = 'Pertandingan sedang berlangsung. Tunggu selesai, lalu coba lagi.';
const BOTS = ['Ucok', 'Tejo', 'Bejo', 'Paijo', 'Asep', 'Udin', 'Joko', 'Kirun', 'Mamat', 'Slamet'], ULANG = 4; // ULANG: jumlah paket lama yang eventnya ikut dikirim lagi
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const bebas = (id) => typeof id === 'string' && Object.hasOwn(CHAR, id);

const medali = (c) => (Array.isArray(c?.medali) ? [0, 1, 2].filter((l) => c.medali.includes(l)) : []); // berasal dari server pusat, bukan dari pemainnya
const kiperSah = (id) => id === 'acak' || bebas(id);

export class Room {
  // onMain(): pertandingan dimulai; onSkor(m, rows): pertandingan sah selesai
  constructor({ code = null, onMain, onSkor, tamat = () => [] } = {}) { // tamat(): milik tuan rumah
    Object.assign(this, { code, onMain, onSkor, tamat }); this.slots = Array(SLOTS).fill(null); this.cfg = { endless: false, time: 180, level: 1, arena: 'gedung', rompi: false, lang: 'id', kiper: ['acak', 'acak'] }; this.host = null; this.sim = null; this.skip = new Set();
  }
  humans() { return this.slots.filter((s) => s && s.c).map((s) => s.c); }
  send(o) { for (const c of this.humans()) c.send(o); }
  freeChar() { const used = new Set([...this.slots.filter(Boolean).map((s) => s.char), ...this.cfg.kiper]); return pick(BIASA.filter((c) => !used.has(c.id))).id; }
  add(c, char) {
    if (this.sim) return MAIN;
    const n = [0, 1].map((t) => this.slots.filter((s, i) => s?.c && (i < 3 ? 0 : 1) === t).length), urut = [0, 1, 2, 3, 4, 5].sort((a, b) => (n[0] <= n[1] ? a - b : (b >= 3) - (a >= 3) || a - b)); // masuk ke tim yang manusianya lebih sedikit
    let i = urut.find((k) => !this.slots[k]); i ??= urut.find((k) => this.slots[k].bot); if (i === undefined) return PENUH;
    let name = c.name; for (let k = 2; this.humans().some((q) => q.nama.toLowerCase() === name.toLowerCase()); k++) name = `${c.name} ${k}`; c.nama = name; // nama kembar diberi nomor
    this.slots[i] = { c, name, char: bebas(char) && bolehKarakter(char, c.tamat) ? char : this.freeChar() }; this.host ??= c; this.sync(); return null;
  }
  remove(c) {
    const i = this.slots.findIndex((s) => s?.c === c); if (i < 0) return; const s = this.slots[i]; this.skip.delete(c);
    if (this.sim) { const f = this.sim.f[s.fi]; f.bot = true; f.level = this.cfg.level; f.name = s.name + ' (bot)'; f.ai = null; this.slots[i] = { bot: true, name: s.name, char: s.char, fi: s.fi }; this.send({ t: 'left', i: s.fi, name: s.name }); } else this.slots[i] = null;
    this.sync(); this.trySkip();
  }
  destroy() { this.sim = null; this.slots.fill(null); }
  sync() {
    const base = { t: 'room', code: this.code, cfg: this.cfg, play: !!this.sim, slots: this.slots.map((s) => s && { name: s.name, char: s.char, bot: !!s.bot, host: s.c === this.host && !!s.c, medali: medali(s.c) }) };
    for (const c of this.humans()) c.send({ ...base, you: this.slots.findIndex((s) => s?.c === c), host: c === this.host });
  }
  setChar(c, id) { const s = !this.sim && this.slots.find((q) => q?.c === c); if (s && bebas(id) && bolehKarakter(id, c.tamat)) { s.char = id; this.sync(); } }
  setBot(i, on) { if (this.sim || !(i >= 0 && i < SLOTS)) return; const s = this.slots[i]; if (s?.c) return; if (on) { const used = new Set(this.slots.filter(Boolean).map((q) => q.name)); this.slots[i] = { bot: true, name: pick(BOTS.filter((n) => !used.has(n))), char: this.freeChar() }; } else this.slots[i] = null; this.sync(); }
  config(p) {
    if (this.sim) return; const c = this.cfg;
    if (typeof p.endless === 'boolean') c.endless = p.endless; if ([180, 300, 600].includes(p.time)) c.time = p.time; if ([0, 1, 2].includes(p.level)) c.level = p.level; if (p.arena === 'acak' || (ARENAS.some(([id]) => id === p.arena) && bolehVenue(p.arena, this.tamat()))) c.arena = p.arena;
    if (typeof p.rompi === 'boolean') c.rompi = p.rompi; if (['id', 'en'].includes(p.lang)) c.lang = p.lang; if (Array.isArray(p.kiper)) for (const t of [0, 1]) if (kiperSah(p.kiper[t]) && bolehKarakter(p.kiper[t], this.tamat())) c.kiper[t] = p.kiper[t]; this.sync();
  }
  setKiper(c, tim, id) { const i = this.slots.findIndex((s) => s?.c === c); if (this.sim || i < 0 || ![0, 1].includes(tim) || !kiperSah(id) || !bolehKarakter(id, c.tamat) || (c !== this.host && (i < 3 ? 0 : 1) !== tim)) return; this.cfg.kiper[tim] = id; this.sync(); } // tamu hanya boleh memilih kiper timnya sendiri
  petualangan(lv) { // Adventure: lawan, venue, dan aturannya ditentukan level; pemain memimpin tim merah bersama dua bot
    const L = LEVEL[lv - 1]; if (this.sim || this.code || !L) return false; const lawan = [L.bos, ...L.kawal]; Object.assign(this.cfg, { endless: false, time: L.time, level: L.bot, arena: L.arena, target: L.target ?? 0, semangat: L.semangat ?? 0, ributan: L.ributan ?? 0, gelap: L.gelap ?? 0, lipat: L.lipat ?? 1, modal: L.modal ?? [0, 0], kejar: L.kejar ?? 1, teman: L.teman ?? L.bot, lv, kiper: ['acak', L.kiper] });
    lawan.forEach((id, i) => { this.slots[3 + i] = { bot: true, name: CHAR[id].name, char: id }; }); return true;
  }
  move(c, to) { const i = this.slots.findIndex((s) => s?.c === c); if (this.sim || !(to >= 0 && to < SLOTS) || i < 0 || this.slots[to]?.c) return; [this.slots[i], this.slots[to]] = [this.slots[to], this.slots[i]]; this.sync(); }

  start() {
    if (this.sim) return; for (let i = 0; i < SLOTS; i++) if (!this.slots[i]) this.setBot(i, true); // selalu 3 lawan 3 + kiper
    const kiper = [...this.cfg.kiper]; for (const t of [0, 1]) if (kiper[t] === 'acak') { const pakai = new Set([...this.slots.map((s) => s.char), ...kiper]); kiper[t] = pick(BIASA.filter((c) => !pakai.has(c.id))).id; }
    this.sim = new Match({ ...this.cfg, players: this.slots.map((s, i) => ({ char: s.char, name: s.name, bot: !!s.bot, bos: !!this.cfg.lv && i === 3, level: i < 3 ? this.cfg.teman ?? this.cfg.level : this.cfg.level })), keepers: kiper }); this.slots.forEach((s, i) => { s.fi = i; }); this.skip.clear();
    const cfg = { ...this.cfg, arena: this.cfg.arena === 'acak' ? pick(VENUE)[0] : this.cfg.arena }; // acak diundi sekali, sama untuk semua pemain
    this.last = performance.now(); this.acc = 0; this.no = 0; this.lama = []; this.onMain?.();
    const players = this.sim.roster().map((p, i) => ({ ...p, medali: medali(this.slots[i]?.c) })); for (const s of this.slots) s.c?.send({ t: 'go', cfg, me: s.fi, players }); this.sync();
  }
  // Dipanggil sesering mungkin oleh pewaktu; langkah simulasi tetap 1/TICK detik.
  // Snapshot boleh hilang di jalan, jadi event 4 paket terakhir ikut dikirim ulang; penerima menyaringnya lewat nomor n.
  tick(now = performance.now()) {
    if (!this.sim) return; const dt = 1 / TICK, ev = []; let k = 0; this.acc = Math.min(this.acc + (now - this.last) / 1000, 0.25); this.last = now;
    try { while (this.acc >= dt) { this.acc -= dt; for (const f of this.sim.f) if (f.bot) botThink(this.sim, f, dt); this.sim.step(dt); ev.push(...this.sim.ev); k++; } } catch (e) { console.error('[sim]', e); this.stop(); return; }
    if (!k) return; this.sim.ev = ev; const s = this.sim.snapshot(); this.sim.ev = []; const n = ++this.no, l = (this.lama = this.lama.filter((q) => q[0] >= n - ULANG)); this.send({ ...s, t: 's', n, l }); if (s.e.length) this.lama = [...l, [n, s.e]];
    if (this.sim.phase === 'end' && this.sim.pt > 6) this.stop();
  }
  input(c, m) {
    const s = this.slots.find((q) => q?.c === c), f = this.sim?.f[s?.fi]; if (!f) return; const n = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
    if (!(m.q <= s.q)) { s.q = m.q; f.in.x = n(m.x); f.in.z = n(m.z); f.in.run = !!m.r; f.in.block = !!m.b; f.in.a = !!m.h; } // paket gerak yang datang terlambat diabaikan, tetapi tekanan tombolnya tetap dihitung
    if (Array.isArray(m.p)) for (const p of m.p.slice(0, 6)) if (typeof p === 'string' && p.length === 1 && 'agbust'.includes(p) && f.press.length < 8) f.press.push(p);
  }
  trySkip(c) { if (c) this.skip.add(c); const s = this.sim; if (!s || s.phase !== 'masuk') return; const h = this.humans(); if (h.length && h.every((q) => this.skip.has(q))) s.pt = 99; else if (c) this.send({ t: 'skip', n: h.filter((q) => this.skip.has(q)).length, of: h.length }); }
  stop() {
    const s = this.sim; if (!s) return; this.sim = null; const w = s.result?.team ?? -1;
    const rows = s.f.map((f) => { const own = f.gk ? null : this.slots[f.i]?.c, q = f.stat; return { slot: f.i, name: f.name.slice(0, 16), bot: !own, gk: f.gk, char: f.char, team: f.team, won: s.result ? f.team === w : null, gol: q.gol, assist: q.assist, gaya: Math.round(q.gaya), tepis: q.tepis, rebut: q.rebut, dmg: Math.round(q.dmg), kuning: q.kuning, merah: q.merah }; });
    if (s.time > 20 && (s.result || s.endless)) this.onSkor?.({ endless: s.endless, how: s.result?.how ?? null, duration: Math.round(s.main), sc: s.sc, rusuh: s.rusuhN }, rows);
    this.send({ t: 'end', how: s.result?.how ?? null, team: w, sc: s.sc, endless: s.endless, rows }); this.sync();
  }
}
