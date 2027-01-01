// Pertandingan sepak bola jalanan 4 lawan 4 (otoritatif, dijalankan server 30x per detik).
// Babak: masuk -> siap -> main <-> gol, main -> langgar (kartu) -> siap, dan sesekali main -> ricuh -> fight (RUSUH!) -> bubar -> siap.
import { Fight } from './fight.js';
import { CHAR, setara } from './characters.js';
import { HL, HW, GW, GH, GD, ROOF, BR, GRAV, FIELD, SEPAK, UDARA, REBUT, SLEDING, TEPIS, LINGKAR, KIPER_LV, DUR, ITEMS, T_MASUK, T_SIAP, T_GOL, T_RICUH, T_RUSUH, T_BUBAR, T_LANGGAR, T_KARTU, T_OPER, KAKI, HUKUMAN, RAWAN, JARAK_BEBAS, RUSUH_METER, RUSUH_BONUS } from './moves.js';
import { TRIK, SPESIAL, speedAt, ballPath, dribble } from './gaya.js';
import { clamp, lerp, angDiff } from './m3.js';

const HOLD = new Set(['free', 'trik', 'spesial', 'sepak', 'gkpegang', 'gklempar', 'gktepis']); // state yang boleh menguasai bola
const LAID = new Set(['fall', 'down', 'getup']);
const PADAM = 8, KELABAKAN = 0.62; // lama listrik padam (detik), dan sisa kemampuan kiper menepis selama gelap
const PI = Math.PI, sgn = (v) => (v < 0 ? -1 : 1);
const LEMPAR = ['kursi', 'panci', 'bambu', 'kursi', 'gas']; // barang yang dilempar penonton saat RUSUH

export class Match extends Fight {
  // players: 6 pemain lapangan (0-2 merah, 3-5 biru); keepers: 2 id karakter (selalu dimainkan bot)
  // target: banyak gol yang langsung mengakhiri pertandingan (Adventure), 0 = tidak dipakai; semangat: isi Bar Gaya bos per detik; ributan: jumlah RUSUH yang pasti terjadi; gelap: listrik padam kira-kira tiap sekian detik; lipat: Bar Gaya bos terisi sekian kali lebih cepat; modal: skor awal [merah, biru]; kejar: selama tertinggal, Bar Gaya tim merah terisi sekian kali lebih cepat
  // kekuatan penuh karakter terkuat (Menteri, Presiden) hanya untuk bos level (players[i].bos); selain itu dipakai angka setara-nya
  constructor({ endless, time, level = 1, target = 0, semangat = 0, ributan = 0, gelap = 0, lipat = 1, modal = [0, 0], kejar = 1, players, keepers, rnd = Math.random }) {
    super(); this.endless = !!endless; this.target = target; this.semangat = semangat; this.ributan = ributan; this.gelap = gelap; this.lipat = lipat; this.kejar = kejar; this.padam = 0; this.nyala = gelap * 0.8; this.rnd = rnd; this.limit = endless ? 0 : time; this.clock = this.limit; this.time = 0; this.main = 0; this.over = 0;
    this.phase = 'masuk'; this.pt = 0; this.ev = []; this.items = []; this.balls = []; this.puddles = []; this.nid = 1; this.result = null;
    this.sc = [...modal]; this.emas = false; this.emasT = 0; this.call = null; this.armed = -1; this.con = 0; this.rusuhN = 0;
    this.f = [...players.map((p, i) => this.make(i, p, i < 3 ? 0 : 1)), ...keepers.map((k, t) => this.make(FIELD + t, { char: k, name: CHAR[k].name, bot: true, level }, t, true))];
    this.b = { x: 0, y: BR, z: 0, vx: 0, vy: 0, vz: 0, own: -1, last: -1, as: -1, asT: 0, to: -1, sh: null, wall: 0, id: 0, off: true, net: false, pas: false, mag: -1, toT: 0 };
    this.susun(); this.plan(); this.lineup();
  }
  make(i, p, team, gk = false) {
    const c = p.bos ? CHAR[p.char] : setara(CHAR[p.char]); return { i, char: p.char, c, name: p.name, bot: !!p.bot, level: p.level ?? 1, pw: gk ? 0.85 : 1, team, gk, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0,
      st: 'free', t: 0, mv: '', p: -1, role: 0, sq: 0, tp: 0, hp: c.hp, max: c.hp, sta: 100, met: 20, item: null, alive: true, inv: 0, face: 'u', combo: 0, comboT: 0, stun: 0, dur: 0,
      fx: { burn: 0, conf: 0, slip: 0, pois: 0 }, lastHit: 9, done: {}, in: { x: 0, z: 0, run: false, block: false, a: false }, press: [], by: -1, cd: 0, gr: 0, sup: 0, sd: 1, lt: '', sv: -1, beat: 0, gasak: 0, siaga: 0, luncur: null, kuning: 0, out: 0, kny: 0,
      stat: { gol: 0, assist: 0, gaya: 0, tepis: 0, rebut: 0, dmg: 0, pins: 0, kos: 0, kuning: 0, merah: 0 } };
  }
  roster() { return this.f.map((f) => ({ char: f.char, name: f.name, bot: f.bot, team: f.team, max: f.max, gk: f.gk })); }
  susun() { this.lap = this.f.filter((f) => !(f.out > 0)); } // yang sedang boleh bermain (tidak kena kartu merah)
  dir(team) { return team ? -1 : 1; } // merah menyerang ke kanan (+x), biru ke kiri
  plan() { // kapan RUSUH muncul: acak, tapi tidak di awal dan tidak di detik-detik akhir
    const R = this.rnd; if (this.ributan) { const n = this.ributan, span = (this.limit * 0.72) / n; this.next = Array.from({ length: n }, (_, k) => this.limit * 0.14 + span * k + R() * span * 0.45); return; } if (this.target) { this.next = [32 + R() * 20, 110 + R() * 50]; return; } // pertandingan ber-target bisa selesai cepat: RUSUH dimajukan
    if (this.endless) { this.next = [this.main + 45 + R() * 70]; return; }
    const n = this.limit <= 120 ? 1 : this.limit <= 180 ? 1 + (R() < 0.4) : this.limit <= 300 ? 1 + (R() < 0.6) : 2 + (R() < 0.5), span = (this.limit * 0.68) / n;
    this.next = Array.from({ length: n }, (_, k) => this.limit * 0.14 + span * k + R() * span * 0.8);
  }

  // ---------- posisi awal
  place(f, x, z, yaw) { this.tele(f, x, z, yaw); f.in.x = f.in.z = 0; f.press.length = 0; f.cd = f.gr = f.kny = 0; f.p = -1; f.y = 0; this.set(f, 'free'); }
  lineup() { for (const f of this.f) { const d = this.dir(f.team), k = f.gk ? 3 : f.i % 3; this.place(f, -d * (1.1 + k * 1.15), 0.4, PI); } this.b.off = true; }
  kickoff(team) { // team = yang memulai; -1 = bola dijatuhkan di tengah
    this.phase = 'siap'; this.pt = 0; this.bangku(); const b = this.b; Object.assign(b, { x: 0, y: team < 0 ? 4.6 : BR, z: 0, vx: 0, vy: 0, vz: 0, own: -1, last: -1, as: -1, to: -1, sh: null, wall: 0, off: false, net: false, pas: false, mag: -1 }); b.id++; this.call = null;
    for (const t of [0, 1]) {
      const d = this.dir(t), l = this.lap.filter((f) => f.team === t && !f.gk), h = l.find((f) => !f.bot) ?? l[0], rest = l.filter((f) => f !== h), yaw = (d * PI) / 2;
      this.place(h, -d * (t === team ? 0.55 : 2.6), 0, yaw); rest.forEach((f, k) => this.place(f, -d * 4.4, k ? 2.7 : -2.7, yaw)); this.place(this.f[FIELD + t], -d * (HL - 0.75), 0, yaw); if (t === team) { b.own = h.i; b.last = h.i; }
    }
  }

  bangku() { for (const f of this.f) if (f.out > 0 && f.st !== 'keluar') { this.place(f, -this.dir(f.team) * (2 + (f.i % 3) * 0.9), HW + 0.48, PI); this.set(f, 'keluar'); } } // yang kena kartu merah menunggu di luar pagar seberang

  // ---------- langkah utama
  step(dt) {
    const bos = this.lipat > 1 ? this.f[3] : null, m = bos?.met, p = this.phase, L = this.kejar > 1 && this.sc[0] < this.sc[1] ? [0, 1, 2].map((i) => this.f[i].met) : null; this.langkah(dt); if (L && p === this.phase) L.forEach((q, i) => { const f = this.f[i]; if (f.met > q) f.met = Math.min(100, f.met + (f.met - q) * (this.kejar - 1)); }); if (bos && p === this.phase && bos.met > m) bos.met = Math.min(100, bos.met + (bos.met - m) * (this.lipat - 1));
  }
  langkah(dt) {
    this.ev.length = 0; this.pt += dt; this.time += dt; const p = this.phase;
    if (p === 'masuk') { for (const f of this.f) { f.press.length = 0; f.t += dt; } if (this.pt > T_MASUK) this.kickoff(this.sc[0] !== this.sc[1] ? (this.sc[0] < this.sc[1] ? 0 : 1) : this.rnd() < 0.5 ? 0 : 1); return; } // yang tertinggal sejak awal memulai bola
    if (p === 'siap') { for (const f of this.f) { f.press.length = 0; f.t += dt; } this.carry(); if (this.pt > T_SIAP) { this.phase = 'main'; this.pt = 0; this.emit('peluit', 1); } return; }
    if (p === 'fight') return this.stepFight(dt);
    if (p === 'main') this.tickClock(dt); else this.padam = 0;
    if (this.phase !== p) return; // babak berganti di tengah langkah
    if (this.call && (this.call.t -= dt) <= 0) this.call = null;
    for (const f of this.f) { this.tickMain(f, dt); if (this.phase !== p) return; }
    this.separate(); this.tickBola(dt);
    if (this.phase === 'ricuh' && this.pt > T_RICUH) this.startFight();
    else if (this.phase === 'langgar') this.kartu();
    else if (this.phase === 'bubar' && this.pt > T_BUBAR) this.kickoff(-1);
    else if (this.phase === 'gol' && this.pt > T_GOL) { if (!this.endless && (this.emas || this.clock <= 0 || this.penuh()) && this.sc[0] !== this.sc[1]) this.finish(); else this.kickoff(this.con); }
  }
  tickClock(dt) {
    if (this.gelap) { if (this.padam > 0) this.padam -= dt; else if ((this.nyala -= dt) <= 0) { this.nyala = this.gelap * (0.8 + this.rnd() * 0.4); this.padam = PADAM; } }
    this.main += dt; for (const f of this.f) if (f.out > 0 && (f.out -= dt) <= 0) this.kembali(f);
    if (this.next.length && this.main > this.next[0]) { this.armed = Math.max(0, this.armed) + dt; if (this.armed > 11) this.ricuh(-1, -1); if (this.phase !== 'main') return; }
    if (!this.limit) return; if (this.emas) { this.emasT += dt; return; }
    this.clock = Math.max(0, this.clock - dt); if (this.clock > 0) return; if (this.b.sh && (this.over += dt) < 1.6) return; // biarkan tembakan terakhir selesai
    if (this.sc[0] === this.sc[1]) { this.emas = true; this.emit('emas'); this.emit('peluit', 2); } else this.finish();
  }
  penuh() { return this.target > 0 && Math.max(...this.sc) >= this.target; }
  finish() {
    if (this.phase === 'end') return; this.phase = 'end'; this.pt = 0; const w = this.sc[0] > this.sc[1] ? 0 : 1; this.result = { team: w, how: this.emas ? 'GOL EMAS' : this.penuh() ? 'TARGET GOL' : 'WAKTU HABIS' };
    for (const f of this.f) { f.vx = f.vz = 0; f.press.length = 0; if (!LAID.has(f.st) && !f.out) { if (f.team === w) f.yaw = PI; this.set(f, f.team === w ? 'win' : 'sedih'); } } if (this.b.own >= 0) this.lepas(); this.emit('peluit', 3); this.emit('menang', w);
  }
  stepFight(dt) {
    for (const f of this.f) this.tick(f, dt); this.separate(); this.tickItems(dt); this.tickBalls(dt);
    for (const p of this.puddles) p.t -= dt; this.puddles = this.puddles.filter((p) => p.t > 0); if (this.pt > T_RUSUH) this.bubar();
  }

  // ---------- pelanggaran: sleding yang mengenai kaki sebelum bola
  kotor(f, c) { const b = this.b; return Math.hypot(b.x - f.x, b.z - f.z) - this.dist(f, c) > KAKI; }
  langgar(f, c) {
    const b = this.b, gx = -this.dir(f.team) * HL, jauh = Math.abs(gx - c.x), tutup = this.lap.some((o) => o.team === f.team && !o.gk && o !== f && Math.abs(gx - o.x) < jauh - 0.3);
    this.phase = 'langgar'; this.pt = 0; this.call = null; b.mag = -1; b.sh = null; f.done.b = 1; this.foul = { by: f.i, v: c.i, x: clamp(c.x, 3.4 - HL, HL - 3.4), z: clamp(c.z, 1 - HW, HW - 1), bahaya: Math.hypot(gx - c.x, c.z) < RAWAN && !tutup };
    this.emit('langgar', f.i, c.i); this.emit('peluit', 2);
  }
  kartu() {
    const q = this.foul, f = this.f[q.by]; if (this.pt > T_KARTU && !q.ok) {
      q.ok = 1; f.kuning++; const dua = f.kuning > 1, merah = dua || q.bahaya; f.stat[merah ? 'merah' : 'kuning']++; if (merah) { f.out = HUKUMAN; f.kuning = 0; } f.vx = f.vz = 0; f.yaw = PI; this.set(f, 'sedih'); this.emit('kartu', f.i, merah ? 2 : 1, dua ? 1 : 0);
    }
    if (this.pt > T_LANGGAR) this.bebas();
  }
  bebas() { // tendangan bebas dari tempat pelanggaran untuk yang dijatuhkan
    const q = this.foul, f = this.f[q.by], k = this.f[q.v], d = this.dir(k.team), b = this.b; this.foul = null; this.phase = 'siap'; this.pt = 0;
    if (f.out > 0) { this.susun(); if (!this.lap.some((o) => o.team === f.team && !o.gk)) this.kembali(this.f.filter((o) => o.team === f.team && o !== f && o.out > 0).sort((p, r) => p.out - r.out)[0]); } this.bangku(); // satu tim tidak pernah tanpa pemain lapangan
    let n = 0, m = 0; for (const o of this.lap) {
      let { x, z } = o; const D = Math.hypot(x - q.x, z - q.z); if (o !== k && !o.gk) { if (o.team !== k.team && D < JARAK_BEBAS) { x = q.x + d * JARAK_BEBAS; z = q.z + [0, 1.3, -1.3][n++ % 3]; } else if (o.team === k.team && D < 1.4) { x = q.x - d * 2; z = q.z + (m++ ? -1.8 : 1.8); } }
      if (o === k) { x = q.x; z = q.z; } if (o.gk) { x = -this.dir(o.team) * (HL - 0.75); z = 0; } this.place(o, clamp(x, 0.4 - HL, HL - 0.4), clamp(z, 0.4 - HW, HW - 0.4), o.team === k.team ? (d * PI) / 2 : (-d * PI) / 2);
    }
    Object.assign(b, { x: q.x, y: BR, z: q.z, vx: 0, vy: 0, vz: 0, own: k.i, last: k.i, as: -1, to: -1, sh: null, wall: 0, off: false, net: false, pas: false, mag: -1 }); b.id++; k.gr = 0.8; this.emit('bebas', k.i);
  }
  kembali(f) { f.out = 0; f.kuning = 0; this.susun(); this.place(f, -this.dir(f.team) * 2, HW - 0.45, PI); this.emit('kembali', f.i); }

  // ---------- RUSUH!
  contact(a, b) { // tekel atau rebutan keras: pemicu alami RUSUH bila waktunya sudah tiba
    if (this.armed < 0 || this.phase !== 'main') return; if (this.limit && !this.emas && this.clock < 12) { this.next = []; this.armed = -1; return; } this.ricuh(a.i, b.i);
  }
  ricuh(a, b) {
    const q = this.b; if (this.armed < 16 && (q.sh || this.f.some((f) => f.st === 'gktepis' || f.st === 'udara'))) return; // jangan memotong peluang gol
    this.armed = -1; this.next.shift(); this.rusuhN++; this.phase = 'ricuh'; this.pt = 0; q.own = -1; q.off = true; q.sh = null; this.emit('ricuh', a, b, q.x, q.z);
    for (const f of this.f) { f.vx = f.vz = 0; f.y = 0; f.sup = 0; f.press.length = 0; f.gaya = f.met; if (!LAID.has(f.st) && !f.out) this.set(f, 'marah'); }
  }
  startFight() {
    this.phase = 'fight'; this.pt = 0; const bersih = () => ({ burn: 0, conf: 0, slip: 0, pois: 0 });
    for (const f of this.f) { f.hp = f.max * 0.6; f.kny = 0; f.met = RUSUH_METER; f.sta = 100; f.stun = 0; f.fx = bersih(); f.dmg0 = f.stat.dmg; f.press.length = 0; f.ai = null; if (f.out > 0) this.place(f, f.x, HW - 0.45, PI); /* kartu merah tidak berlaku saat RUSUH: ikut turun */ if (!LAID.has(f.st)) this.set(f, 'free'); } this.emit('rusuh');
    LEMPAR.forEach((type, k) => { const x = -6 + k * 3 + this.rnd() * 1.5; this.items.push({ id: this.nid++, type, x, y: 2.6 + this.rnd(), z: HW - 0.5, yaw: this.rnd() * 6, st: 'air', by: -1, own: -1, uses: ITEMS[type].uses, vx: this.rnd() - 0.5, vy: 3, vz: -2.5 - this.rnd() * 4, t: 0 }); });
  }
  bubar() {
    const d = [0, 0]; for (const f of this.f) d[f.team] += f.stat.dmg - f.dmg0; const w = Math.abs(d[0] - d[1]) < 1 ? -1 : d[0] > d[1] ? 0 : 1; this.phase = 'bubar'; this.pt = 0;
    for (const f of this.f) {
      if (f.p >= 0) this.release(f); f.item = null; f.koT = 0; f.ko = undefined; f.hp = f.max; f.fx = { burn: 0, conf: 0, slip: 0, pois: 0 }; f.met = Math.min(100, (f.gaya ?? 20) + (f.team === w ? RUSUH_BONUS : 0)); f.press.length = 0; f.ai = null; f.vx = f.vz = 0; f.y = 0;
      if (!LAID.has(f.st)) this.set(f, 'free'); else if (f.st === 'down') f.dur = Math.min(f.dur, f.t + 0.3);
    }
    this.items = []; this.balls = []; this.puddles = []; this.emit('bubar', w, Math.round(d[0]), Math.round(d[1])); this.emit('peluit', 3); if (this.endless) this.plan();
  }

  // ---------- satu pemain saat sepak bola
  tickMain(f, dt) {
    f.t += dt; f.inv = Math.max(0, f.inv - dt); f.lastHit += dt; f.cd -= dt; f.gr -= dt; f.sup = Math.max(0, f.sup - dt); f.kny = Math.max(0, f.kny - dt); if (f.i === 3 && this.semangat && this.phase === 'main') f.met = Math.min(100, f.met + this.semangat * dt); f.fx.conf = Math.max(0, f.fx.conf - dt); f.fx.slip = f.fx.burn = f.fx.pois = 0; f.hp = f.max;
    const run = f.st === 'free' && (f.in.run || f.kejar) && Math.hypot(f.vx, f.vz) > 3; f.sta = clamp(f.sta + (run ? -10 : 14) * dt, 0, 100);
    const play = this.phase === 'main', press = play ? f.press.splice(0) : ((f.press.length = 0), []);
    const h = this['k_' + (!f.gk ? f.st : { free: 'kiper', rebut: 'gkrebut', sleding: 'gksleding' }[f.st] ?? f.st)] || this['st_' + f.st]; if (h) h.call(this, f, dt, press, play);
  }
  nearFoe(f, max = 99) { let best = null, bd = max; for (const o of this.lap) if (o.team !== f.team && !o.gk) { const d = this.dist(f, o); if (d < bd) { bd = d; best = o; } } return best; }
  // ---------- bantuan otomatis: menjemput operan, memepet lawan (tombol tembak/rebut ditahan), dan bola udara
  terima(f) { const b = this.b; return b.to === f.i && b.own < 0 && b.pas && !b.off && b.mag < 0 && this.time - b.toT < T_OPER; } // operan kawan sedang menuju f
  temu(f, atas, turun) { // titik paling awal yang bisa dicapai f di lintasan bola, dengan tinggi bola di bawah `atas`
    const b = this.b, h = 1 / 30, sp = 4.8 * (1 + (f.c.speed - 1) * 0.75); let { x, y, z, vx, vy, vz } = b;
    for (let t = h; t < 2.2; t += h) {
      vy -= GRAV * h; x += vx * h; y += vy * h; z += vz * h; if (y < BR) { y = BR; if (vy < -1.2) { vy *= -0.58; vx *= 0.9; vz *= 0.9; } else vy = 0; } if (y <= BR + 0.01) { const v = Math.hypot(vx, vz), k = Math.max(0, v - 2.5 * h) / (v || 1); vx *= k; vz *= k; }
      if (Math.abs(z) > HW - BR) { z = sgn(z) * (HW - BR); vz *= -0.76; } if (Math.abs(x) > HL - BR) { x = sgn(x) * (HL - BR); vx *= -0.76; }
      if (y < atas && (!turun || vy < 0) && Math.hypot(x - f.x, z - f.z) <= sp * Math.max(0, t - 0.12) + 0.3) break;
    }
    return { x, z };
  }
  arah(f) { // tujuan otomatis, atau null bila pemain bergerak sendiri
    const b = this.b, tahan = f.in.a, c = b.own >= 0 ? this.f[b.own] : null;
    if (this.terima(f)) return this.temu(f, tahan && b.y > 0.5 ? 1.75 : 1.2, tahan && b.y > 0.5);
    if (!tahan || b.off || b.mag >= 0) return null;
    if (c) { if (c.team === f.team || c.gk) return null; const D = this.dist(f, c); if (D < 1.2) return { x: b.x, z: b.z }; const ux = -this.dir(f.team) * HL - c.x, l = Math.hypot(ux, c.z) || 1, T = Math.min(0.5, D * 0.12); return { x: c.x + c.vx * T + (ux / l) * 0.5, z: c.z + c.vz * T - (c.z / l) * 0.5 }; } // sedikit di sisi gawang sendiri
    if (b.sh?.team === f.team || b.to >= 0 && this.f[b.to].team === f.team || Math.hypot(f.in.x, f.in.z) > 0.15) return null; return this.temu(f, 1.2); // bola lepas: dikejar selama arah tidak ditekan
  }
  udara(f, m, ix, iz) { const d = this.dir(f.team); f.ax = ix; f.az = iz; this.set(f, 'udara', m, UDARA[m].dur); f.yaw = m === 'salto' ? (-d * PI) / 2 : Math.atan2(d * HL - f.x, -f.z * 0.6); this.b.mag = f.i; return true; }
  otomatis(f, ix, iz) { // tombol ditahan: sundul/salto/voli atau rebut begitu posisinya pas
    const b = this.b, d = this.dir(f.team); if (f.cd > 0 || b.off || b.mag >= 0) return false;
    if (b.own < 0) {
      const q = this.ahead(0.2), kawan = b.last >= 0 && this.f[b.last].team === f.team; if (b.sh?.team === f.team || q.y < 0.7 || q.y > 2 || b.vy > 1 || Math.hypot(q.x - f.x, q.z - f.z) > 0.95 || !(kawan || Math.hypot(d * HL - f.x, f.z) < 9)) return false;
      const back = Math.sin(f.yaw) * d < -0.15; return this.udara(f, back && q.y > 0.8 && this.rnd() < 0.5 ? 'salto' : q.y > 1.15 ? 'sundul' : 'voli', ix, iz);
    }
    const c = this.f[b.own]; if (c.team === f.team || c.gk || this.dist(f, c) > 1 || this.kebal(c)) return false;
    f.yaw = Math.atan2(c.x - f.x, c.z - f.z); this.set(f, 'rebut', '', REBUT.dur); return true;
  }
  k_free(f, dt, press, play) {
    const b = this.b, has = b.own === f.i, [ix, iz, il] = play ? this.input(f) : [0, 0, 0], tuju = play && !has ? this.arah(f) : null; let mx = ix, mz = iz, ml = il;
    if (tuju) { const dx = tuju.x - f.x, dz = tuju.z - f.z, l = Math.hypot(dx, dz); ml = l < 0.08 ? 0 : Math.min(1, l / 0.45); mx = l ? (dx / l) * ml : 0; mz = l ? (dz / l) * ml : 0; f.kejar = l > 0.6; } else f.kejar = false;
    const jaga = play && f.in.block && !has && !tuju, run = (tuju ? f.kejar && (f.sta > 3 || b.own < 0) : f.in.run && f.sta > 3) && ml > 0.5 && !jaga;
    const sp = (jaga ? 2.3 : run ? (has ? 4.75 : 5.1) : has ? 3.1 : 3.4) * (1 + (f.c.speed - 1) * 0.75) * (f.kny > 0 ? 0.55 : 1) * ml, k = 1 - Math.exp(-(run ? 6.5 : 9) * dt); f.vx += ((ml > 0.01 ? mx / ml : 0) * sp - f.vx) * k; f.vz += ((ml > 0.01 ? mz / ml : 0) * sp - f.vz) * k;
    let want = null; if (jaga || (ml < 0.4 && tuju) || (ml < 0.15 && !has && !b.off)) want = Math.atan2(b.x - f.x, b.z - f.z); else if (ml > 0.15) want = Math.atan2(mx, mz); if (want !== null) f.yaw += clamp(angDiff(want, f.yaw), -11 * dt, 11 * dt);
    f.x += f.vx * dt; f.z += f.vz * dt; this.bounds(f); if (!play) return;
    if (!has && f.in.a && this.otomatis(f, ix, iz)) return;
    if (jaga && b.own >= 0) { const c = this.f[b.own]; if (c.team !== f.team && this.dist(f, c) < 0.95 && f.cd <= 0 && this.rnd() < 1.6 * dt) { this.set(f, 'rebut', '', REBUT.dur); return; } }
    for (const p of press) if (this.aksi(f, p, has, ix, iz, il)) break;
  }
  aksi(f, p, has, ix, iz, il) {
    const b = this.b, d = this.dir(f.team), sepak = (m) => { f.ax = ix; f.az = iz; this.set(f, 'sepak', m, SEPAK[m].dur); return true; };
    if (has) {
      if (p === 'a') { if (f.sup > 0) { f.sup = 0; this.emit('super', f.i); return sepak('super'); } return sepak('tembak'); }
      if (p === 'g') return sepak('oper'); if (p === 'b') return sepak('lambung');
      if (p === 't') return this.trik(f, 'timang', f.yaw);
      if (p === 'u') { // arah tombol menentukan gayanya: maju, mundur, samping, atau diam
        if (il < 0.35) return this.trik(f, 'timang', f.yaw); const a = Math.atan2(ix, iz), fw = ix * d, o = this.nearFoe(f, 2.1); f.sd = this.rnd() < 0.5 ? -1 : 1;
        if (fw < -0.55) return this.trik(f, 'putar', a); if (Math.abs(iz) > 0.75) return this.trik(f, 'elastis', a); if (f.in.run) return this.trik(f, 'pelangi', a);
        if (o && Math.abs(angDiff(Math.atan2(o.x - f.x, o.z - f.z), a)) < 0.7) return this.trik(f, 'kolong', Math.atan2(o.x - f.x, o.z - f.z)); return this.trik(f, 'gunting', a);
      }
      if (p === 's') { if (f.met < 100) { this.emit('deny', f.i); return false; } f.met = 0; f.gasak = 0; f.beat = 0; f.stat.gaya += 60; if (il > 0.35) f.yaw = Math.atan2(ix, iz); this.set(f, 'spesial', f.char, SPESIAL[f.char].dur); this.emit('spesial', f.i); return true; }
      return false;
    }
    const D = Math.hypot(b.x - f.x, b.z - f.z), bebas = b.own < 0 && f.cd <= 0 && b.mag < 0 && !b.off;
    if (p === 'a' || p === 'u') {
      if (bebas) { // voli, sundul, atau salto bila bola di udara dekat
        const q = this.ahead(0.2), dq = Math.hypot(q.x - f.x, q.z - f.z);
        if (dq < 1.45 && q.y > 0.5 && q.y < 2.5) { const back = Math.sin(f.yaw) * d < -0.15, m = p === 'u' || (back && q.y > 0.8) ? 'salto' : q.y > 1.25 ? 'sundul' : 'voli'; return this.udara(f, m, ix, iz); }
        if (p === 'a' && D < 1.0 && b.y < 0.7 && !b.sh) { this.take(f); return sepak('tembak'); }
      }
      if (f.cd > 0 || this.terima(f)) return false; const c = b.own >= 0 ? this.f[b.own] : null; if (c && c.team === f.team) return false; if (p === 'a' && f.in.a && !c?.gk) return false; // sedang ditahan: otomatis() yang menentukan saatnya
      if (p === 'u') { if (D < 3) f.yaw = Math.atan2(b.x - f.x, b.z - f.z); this.set(f, 'sleding', '', SLEDING.dur); this.emit('whoosh', f.x, 0.4, f.z, 'line'); return true; }
      if (D < 2) f.yaw = Math.atan2(b.x - f.x, b.z - f.z); this.set(f, 'rebut', '', REBUT.dur); return true;
    }
    if (p === 'g') { const c = b.own >= 0 && this.f[b.own]; if (c && c.team === f.team) { this.call = { i: f.i, t: 1.3 }; this.emit('minta', f.i); return false; } if (bebas && D < 1.0 && b.y < 0.8) { this.take(f); return sepak('oper'); } return false; }
    if (p === 't' && this.terima(f)) return false; if (p === 't') { this.set(f, 'taunt', '', DUR.taunt); f.vx = f.vz = 0; this.emit('taunt', f.i); return true; }
    if (p === 's') this.emit('deny', f.i, 1); return false;
  }
  ahead(t) { const b = this.b; let y = b.y + b.vy * t - 0.5 * GRAV * t * t; if (y < BR) y = BR + Math.abs(y - BR) * 0.5; return { x: b.x + b.vx * t, y, z: b.z + b.vz * t }; }
  style(f, n) { f.met = Math.min(100, f.met + n); f.stat.gaya += n; }
  take(f) { // f menguasai bola
    const b = this.b, p = b.last >= 0 ? this.f[b.last] : null;
    if (p && p !== f) { if (p.team === f.team) { b.as = p.i; b.asT = this.time; if (b.wall && b.pas) { this.style(f, 10); this.style(p, 10); this.emit('tembok', p.i, f.i); } } else b.as = -1; }
    Object.assign(b, { own: f.i, last: f.i, to: -1, sh: null, wall: 0, pas: false, vx: 0, vy: 0, vz: 0, mag: -1 }); f.gr = 0.28; this.emit('kuasai', f.i);
  }
  lepas(vx = 0, vy = 0, vz = 0) { const b = this.b; if (b.own >= 0) this.f[b.own].cd = 0.5; Object.assign(b, { own: -1, vx, vy, vz, to: -1, sh: null, wall: 0, pas: false }); b.id++; }

  // ---------- tendangan
  k_sepak(f, dt) {
    const S = SEPAK[f.mv], b = this.b, d = this.dir(f.team); this.slide(f, dt, f.mv === 'super' ? 7 : 4);
    if (f.t < S.hit) { let a = null; if (f.mv === 'tembak' || f.mv === 'super') a = Math.atan2(d * HL - f.x, (f.az || 0) * GW - f.z); else if (Math.hypot(f.ax, f.az) > 0.3) a = Math.atan2(f.ax, f.az); if (a !== null) f.yaw += clamp(angDiff(a, f.yaw), -14 * dt, 14 * dt); }
    if (f.t >= S.hit && b.own === f.i && this.once(f, 'k')) { if (f.mv === 'oper' || f.mv === 'lambung') this.oper(f, f.mv === 'lambung'); else this.tembak(f, f.mv === 'super', ''); }
    if (f.t >= S.dur) this.set(f, 'free');
  }
  tembak(f, sup, acro) {
    const b = this.b, d = this.dir(f.team), R = this.rnd, gk = this.f[FIELD + 1 - f.team], n = () => R() + R() - 1, dist = Math.hypot(d * HL - b.x, b.z), foe = this.nearFoe(f), press = foe && this.dist(f, foe) < 1.2 ? 1.35 : 1;
    const side = Math.abs(f.az || 0) > 0.3 ? sgn(f.az) : gk.z > 0.15 ? -1 : gk.z < -0.15 ? 1 : R() < 0.5 ? -1 : 1, lv = f.bot ? [1.5, 1.1, 0.8][f.level] : 0.95, err = (0.12 + dist * 0.05) * press * lv * (sup ? 0.5 : 1) * (acro ? 1.15 : 1);
    const tz = side * (GW - 0.42) + n() * err, ty = clamp(0.35 + R() * 1.15 + n() * err * 0.45, BR, sup ? GH - 0.3 : 3), sp = sup ? 19 : (acro === 'sundul' ? 10.5 : 13) * (0.92 + (f.c.power - 1) * 0.8 + R() * 0.12), dx = d * (HL + 0.2) - b.x, dz = tz - b.z, l = Math.max(0.4, Math.hypot(dx, dz)), T = l / sp;
    Object.assign(b, { own: -1, vx: (dx / l) * sp, vz: (dz / l) * sp, vy: (ty - b.y) / T + 0.5 * GRAV * T, to: -1, wall: 0, pas: false, last: f.i, sh: { by: f.i, team: f.team, sup, acro, t: 0, dist, hit: {} } }); b.id++; f.cd = 0.45; this.emit('tembak', f.i, sup ? 2 : acro ? 1 : 0, b.x, b.y, b.z);
  }
  oper(f, lob) {
    const b = this.b, ix = f.ax || 0, iz = f.az || 0, il = Math.hypot(ix, iz), want = il > 0.3 ? Math.atan2(ix, iz) : f.yaw, call = this.call && this.f[this.call.i]; let m = null, bs = 1e9;
    for (const o of this.lap) { if (o === f || o.team !== f.team || (o.gk && il < 0.3) || LAID.has(o.st)) continue; const a = Math.abs(angDiff(Math.atan2(o.x - f.x, o.z - f.z), want)), q = this.dist(f, o), s = a * 4 + Math.abs(q - 5) * 0.18 + (o.gk ? 3 : 0) - (o === call && il < 0.3 ? 9 : 0); if (a < (il > 0.3 ? 1.05 : 3.2) && s < bs) { bs = s; m = o; } }
    if (f.want !== undefined) { m = this.f[f.want]; f.want = undefined; }
    let tx, tz; if (m) { const T = this.dist(f, m) / (lob ? 7 : 9); tx = clamp(m.x + m.vx * T * 0.8, -HL + 0.5, HL - 0.5); tz = clamp(m.z + m.vz * T * 0.8, -HW + 0.5, HW - 0.5); } else { tx = f.x + Math.sin(want) * 7; tz = f.z + Math.cos(want) * 7; }
    const dx = tx - b.x, dz = tz - b.z, l = Math.max(0.5, Math.hypot(dx, dz)); let sp, vy; if (lob) { const T = 0.55 + l * 0.065; sp = l / T; vy = ((m ? 1.0 : 0.3) - b.y) / T + 0.5 * GRAV * T; } else { sp = clamp(Math.sqrt(25 + 5 * l), 6.5, 11.5); vy = 0.4; }
    Object.assign(b, { own: -1, vx: (dx / l) * sp, vz: (dz / l) * sp, vy, to: m ? m.i : -1, toT: this.time, wall: 0, pas: true, last: f.i, sh: null }); b.id++; f.cd = 0.4; this.call = null; this.emit('oper', f.i, b.to, lob ? 1 : 0);
  }
  k_udara(f, dt) { // sundul, voli, salto: bola ditarik halus ke titik kontak
    const U = UDARA[f.mv], b = this.b; this.slide(f, dt, 5); if (f.mv === 'salto') f.y = 0.35 * Math.sin(PI * clamp(f.t / 0.62, 0, 1));
    if (f.t >= U.hit && this.once(f, 'k') && b.mag === f.i) { b.mag = -1; if (b.own < 0) { const l = b.last >= 0 ? this.f[b.last] : null; if (l && l !== f) { b.as = l.team === f.team ? l.i : -1; b.asT = this.time; } this.style(f, { sundul: 8, voli: 12, salto: 22 }[f.mv]); this.tembak(f, false, f.mv); this.emit('udara', f.i, f.mv); } }
    if (f.mv === 'salto' && f.t > 0.62 && this.once(f, 'land')) this.emit('slam', f.x, 0, f.z, 0.4); if (f.t >= U.dur) { f.y = 0; this.set(f, 'free'); }
  }

  // ---------- merebut bola
  kebal(c) { if (c.st === 'spesial' || c.gk) return true; if (c.st !== 'trik') return c.gr > 0; const T = TRIK[c.mv]; return c.t > T.win[0] && c.t < T.win[1]; }
  k_rebut(f, dt) {
    if (f.t < REBUT.hit) { const v = Math.max(2.6, Math.hypot(f.vx, f.vz)); f.vx = Math.sin(f.yaw) * v; f.vz = Math.cos(f.yaw) * v; } // sambil lari, lajunya terbawa
    this.slide(f, dt, 8); const b = this.b;
    if (f.t >= REBUT.hit && this.once(f, 'h')) {
      const c = b.own >= 0 ? this.f[b.own] : null;
      if (!c) { if (Math.hypot(b.x - f.x, b.z - f.z) < REBUT.range && b.y < 0.9 && !b.off && b.mag < 0) this.take(f); }
      else if (c.team !== f.team && this.dist(f, c) < REBUT.range && this.facing(f, c, 80)) {
        if (this.kebal(c)) { if (c.st === 'trik') { this.kecoh(c, f); return; } }
        else {
          const behind = Math.abs(angDiff(Math.atan2(c.x - f.x, c.z - f.z), c.yaw)) < 1.0;
          if (this.rnd() < (behind ? 0.4 : c.st === 'trik' ? 0.95 : 0.78)) {
            f.stat.rebut++; this.style(f, 8); if (this.rnd() < 0.62) this.take(f); else { const a = this.rnd() * 6.28; this.lepas(Math.sin(a) * 3.5, 2, Math.cos(a) * 3.5); }
            c.cd = 0.8; this.set(c, 'hit', 'gut', 0.42); this.emit('rebut', f.i, c.i); this.contact(f, c); if (this.phase !== 'main') return;
          } else this.emit('gagal', f.i);
        }
      }
    }
    if (f.t >= REBUT.dur || b.own === f.i) { f.cd = b.own === f.i ? 0 : Math.max(f.cd, 0.25); this.set(f, 'free'); }
  }
  k_sleding(f, dt) {
    const b = this.b; if (f.t < SLEDING.aktif) { const v = SLEDING.v * (1 - (f.t / SLEDING.aktif) * 0.45); f.vx = Math.sin(f.yaw) * v; f.vz = Math.cos(f.yaw) * v; } this.slide(f, dt, 7);
    if (f.t > 0.08 && f.t < SLEDING.aktif) {
      const c = b.own >= 0 ? this.f[b.own] : null;
      if (c && this.phase === 'main' && c.team !== f.team && !c.gk && !f.done.h && this.dist(f, c) < SLEDING.range && this.facing(f, c, 70)) {
        f.done.h = 1; const lolos = this.kebal(c) && !(c.st === 'trik' && c.mv !== 'pelangi' && this.rnd() < 0.35); // Pelangi selalu lolos dari sleding
        if (lolos) { if (c.st === 'trik') { this.style(c, 8); this.emit('kecoh', c.i, f.i); } }
        else if (this.kotor(f, c)) { this.lepas(Math.sin(f.yaw) * 1.5, 1, Math.cos(f.yaw) * 1.5); this.knock(c, f.yaw, 3, Math.abs(angDiff(f.yaw, c.yaw)) < 1.4); this.emit('sleding', f.i, c.i); this.langgar(f, c); return; }
        else { f.stat.rebut++; this.style(f, 6); this.lepas(Math.sin(f.yaw) * 5, 2.2, Math.cos(f.yaw) * 5 + (this.rnd() - 0.5) * 3); this.knock(c, f.yaw, 2.4, Math.abs(angDiff(f.yaw, c.yaw)) < 1.4); this.emit('sleding', f.i, c.i); this.contact(f, c); if (this.phase !== 'main') return; }
      } else if (!c && !f.done.b && !b.off && b.mag < 0 && b.y < 0.6 && Math.hypot(b.x - f.x, b.z - f.z) < 0.9) { f.done.b = 1; Object.assign(b, { vx: Math.sin(f.yaw) * 7, vz: Math.cos(f.yaw) * 7, vy: 1.5, last: f.i, sh: null, to: -1, pas: false }); b.id++; this.emit('sapu', f.i); }
    }
    if (f.t >= SLEDING.dur) this.set(f, 'free');
  }
  kecoh(a, v) { if (a.done['e' + v.i]) return; a.done['e' + v.i] = 1; a.beat++; v.vx *= 0.3; v.vz *= 0.3; v.cd = 0.5; this.set(v, 'kecoh', a.mv === 'kolong' ? 'kolong' : this.rnd() < 0.5 ? 'kiri' : 'kanan', DUR.kecoh); this.emit('kecoh', a.i, v.i); }
  k_kecoh(f, dt) { this.slide(f, dt, 5); if (f.t >= f.dur) this.set(f, 'free'); }

  // ---------- freestyle
  trik(f, mv, yaw) { f.yaw = yaw; f.beat = 0; this.set(f, 'trik', mv, TRIK[mv].dur); this.emit('trik', f.i, mv); return true; }
  k_trik(f, dt) {
    const T = TRIK[f.mv], b = this.b; if (b.own !== f.i) { this.set(f, 'free'); return; } const sx = Math.sin(f.yaw), cz = Math.cos(f.yaw), v = T.v * Math.min(1, 0.4 + f.t * 4) * (1 + (f.c.speed - 1) * 0.6); let side = 0;
    if (f.mv === 'elastis') side = f.t < T.dur * 0.42 ? f.sd * 1.2 : -f.sd * 2.6; if (f.mv === 'kolong') side = Math.cos((PI * f.t) / T.dur) * 2.6 * f.sd; if (f.mv === 'putar') side = Math.sin((2 * PI * f.t) / T.dur) * 1.3;
    f.vx = sx * v + cz * side; f.vz = cz * v - sx * side; f.x += f.vx * dt; f.z += f.vz * dt; this.bounds(f);
    if (f.t > T.win[0] && f.t < T.win[1] && this.phase === 'main') for (const o of this.lap) {
      if (o.team === f.team || o.gk || f.done['e' + o.i] || f.done['n' + o.i] || !['free', 'rebut', 'taunt'].includes(o.st) || this.dist(f, o) > (f.mv === 'timang' ? 0.9 : 1.5) || !this.facing(f, o, 115)) continue;
      const tahan = (o.in.block ? 0.55 : 0) + (o.bot ? [0, 0.12, 0.3][o.level] : 0.2); if (o.st !== 'rebut' && this.rnd() < tahan) f.done['n' + o.i] = 1; else this.kecoh(f, o); // menahan Jaga membuat tidak mudah terkecoh
    }
    if (f.t >= T.dur) { const o = this.nearFoe(f, 3.6), g = T.gain * 0.75 * (f.lt === f.mv ? 0.5 : 1) * (f.beat ? 1 + 0.35 * (f.beat - 1) : o ? 0.6 : 0.4); f.lt = f.mv; this.style(f, g); f.gr = 0.2; this.emit('gaya', f.i, f.mv, Math.round(g), f.beat); this.set(f, 'free'); }
  }
  k_spesial(f, dt) {
    const S = SPESIAL[f.mv], b = this.b, t = f.t; if (b.own !== f.i) { this.set(f, 'free'); return; } const [ix, iz, il] = this.input(f); if (S.karpet) { if (t < S.at) f.yaw += clamp(angDiff(Math.atan2(this.dir(f.team) * HL - f.x, -f.z), f.yaw), -14 * dt, 14 * dt); } else if (il > 0.35 && t > 0.3) f.yaw += clamp(angDiff(Math.atan2(ix, iz), f.yaw), -3.4 * dt, 3.4 * dt);
    if (S.karpet && t >= S.at && !f.done.k) { const jauh = Math.hypot(this.dir(f.team) * HL - f.x, f.z), K = (f.done.k = { x: f.x, z: f.z, y: f.yaw, l: clamp(jauh - LINGKAR - 0.3, 1.8, 8.6) }); this.emit('karpet', f.i, K.x, K.z, K.y, K.l); } // berhenti tepat sebelum lingkaran kiper
    const K = f.done.k, v = K && Math.hypot(f.x - K.x, f.z - K.z) > K.l - 0.5 ? 0 : speedAt(S.v, t), side = S.zig && v ? Math.cos(t * 16) * 3.4 : 0, sx = Math.sin(f.yaw), cz = Math.cos(f.yaw); f.vx = sx * v + cz * side; f.vz = cz * v - sx * side; f.x += f.vx * dt; f.z += f.vz * dt; const w = this.bounds(f); if (w && v > 3) f.yaw += clamp(angDiff(Math.atan2(-f.x, -f.z), f.yaw), -8 * dt, 8 * dt);
    if (t >= S.at && this.once(f, 'fx')) this.emit('efek', f.i, f.mv, f.x + sx * 0.6, f.z + cz * 0.6);
    if (t >= S.at && t < (S.until ?? S.at + 0.08)) for (const o of this.lap) { if (o.team === f.team || o.gk || f.done['e' + o.i] || LAID.has(o.st) || (K ? !this.diKarpet(K, o, S.r, t - S.at) : this.dist(f, o) > S.r || (S.until && !this.facing(f, o, 100)))) continue; f.done['e' + o.i] = 1; f.beat++; this.kena(f, o, S.eff); }
    if (t >= S.dur) { f.sup = S.sup ?? 6; f.gr = 0.5; if (f.gasak) { this.style(f, f.gasak); f.gasak = 0; } this.emit('siapsuper', f.i, f.beat); this.set(f, 'free'); }
  }
  // berdiri di jalur karpet yang sedang tergelar (ujungnya melaju 13 m/s)
  diKarpet(K, o, lebar, t) { const dx = o.x - K.x, dz = o.z - K.z, sx = Math.sin(K.y), cz = Math.cos(K.y), al = dx * sx + dz * cz; return al > -0.2 && al < Math.min(K.l + 0.3, t * 13) && Math.abs(dx * cz - dz * sx) < lebar; }
  kena(a, o, eff) { // reaksi lawan terhadap gaya spesial
    const ang = Math.atan2(o.x - a.x, o.z - a.z); o.vx = o.vz = 0; o.y = 0;
    if (eff === 'beku') this.set(o, 'freeze', '', 1.9); else if (eff === 'bingung') { o.fx.conf = 3.4; this.set(o, 'dizzy', '', 1.5); } else if (eff === 'suap') this.set(o, 'greed', '', 2.3);
    else if (eff === 'kenyang') { if (this.b.own === o.i) this.lepas(); o.yaw = ang + PI; this.set(o, 'makan', '', DUR.makan); this.emit('ompreng', o.i, a.i); }
    else if (eff === 'rapat') { if (this.b.own === o.i) this.lepas(); o.yaw = ang + PI; this.set(o, 'rapat', '', DUR.rapat); this.emit('rapat', o.i, a.i); }
    else if (eff === 'hadang') { if (this.b.own === o.i) this.lepas(); o.yaw = ang + PI; this.set(o, 'hadang', '', DUR.hadang); this.emit('warga', o.i, a.i); }
    else if (eff === 'minggir') { const K = a.done.k, s = sgn((o.x - K.x) * Math.cos(K.y) - (o.z - K.z) * Math.sin(K.y)) || 1; if (this.b.own === o.i) this.lepas(); this.knock(o, K.y + s * 1.25, 3.6, false); }
    else if (eff === 'mundur') { this.set(o, 'mundur', '', 1.7); o.vx = Math.sin(ang) * 4.2; o.vz = Math.cos(ang) * 4.2; o.yaw = ang + PI; o.pk = a.i; o.md = 0; }
    else if (eff === 'palak') { const m = Math.min(o.met, 35); o.met -= m; a.gasak += m * 0.6; this.set(o, 'freeze', '', 1.7); this.emit('palak', o.i, a.i, Math.round(m)); } else this.knock(o, ang, eff === 'licin' ? 1.8 : 3.4, false);
  }

  // ---------- kiper
  k_kiper(f, dt, press, play) {
    const b = this.b, d = this.dir(f.team), gx = -d * HL; f.met = Math.min(100, f.met + 1.2 * dt); let tx = gx + d * 0.6, tz = clamp(b.z * 0.34, -GW * 0.8, GW * 0.8), sp = 2.7;
    if (b.own === f.i) { this.pegang(f); return; }
    if (play && !b.off) {
      const to = b.vx * -d; // laju bola menuju gawang ini
      if (b.own < 0 && to > 4.5 && (b.sh || to > 8)) {
        const T0 = (gx + d * 0.35 - b.x) / b.vx, z0 = b.z + b.vz * T0, maju = (f.x + d * 0.1 - b.x) / b.vx, T = maju > 0.05 ? Math.min(T0, maju) : T0, zc = b.z + b.vz * T, q = this.ahead(Math.max(0, T)), hit = Math.abs(z0) < GW + 0.45 && T0 > 0; // dicegat di depan badan kiper, juga saat ia sedang maju
        if (hit && T < 0.95) {
          if (f.sv !== b.id) f.save = this.nilaiTepis(f, T, zc, q.y);
          if (T < (f.save ? 0.4 : 0.26)) { // terbang ke bola; yang gagal terlambat & kurang jauh
            const dz = zc - f.z, rel = -dz * d, jauh = Math.abs(rel) > 0.42, g = f.save ? 1 : 0.35; f.yaw = (d * PI) / 2; f.gz = f.z + dz * g - (jauh ? sgn(dz) * Math.min(0.8, Math.abs(dz)) * (f.save ? 0.85 : 0.2) : 0); f.vx = f.vz = 0;
            if (f.spk && f.save) { f.met = 0; this.emit('gkspesial', f.i); } else f.spk = false; this.set(f, 'gktepis', jauh ? (rel > 0 ? 'kanan' : 'kiri') : q.y > 1.15 ? 'atas' : 'tengah', jauh ? TEPIS.dur : TEPIS.pendek); return;
          }
          tz = lerp(f.z, clamp(zc, -GW, GW), 0.4); sp = 2.2;
        }
      } else {
        const c = b.own >= 0 ? this.f[b.own] : null, D = Math.hypot(b.x - f.x, b.z - f.z), area = Math.hypot(b.x - gx, b.z) < LINGKAR, lawan = c && c.team !== f.team; if (!lawan || !area) { f.siaga = 0; f.luncur = null; }
        if (lawan && area && !LAID.has(c.st) && (f.siaga += dt) > KIPER_LV[f.level].kaget + (this.padam > 0 ? 0.45 : 0)) { if (this.terjang(f, c, D)) return; tx = clamp(c.x + c.vx * 0.15, -HL, HL); tz = c.z + c.vz * 0.15; sp = KIPER_LV[f.level].lari; }
        else if (lawan) { const far = Math.abs(c.x - gx); if (far < 5) tx = gx + d * lerp(1.35, 0.6, clamp((far - 1.5) / 3.5, 0, 1)); }
        else if (!c && area && b.y < 1.9 && f.cd <= 0 && b.mag < 0) { const near = this.lap.some((o) => !o.gk && Math.hypot(o.x - b.x, o.z - b.z) < D - 0.4); if (!near || D < 1.5) { tx = b.x; tz = b.z; sp = 4; } if (D < 0.85 && Math.hypot(b.vx, b.vz) < 8.5) { this.take(f); this.pegang(f); return; } }
      }
    }
    const dx = tx - f.x, dz = tz - f.z, l = Math.hypot(dx, dz), v = this.phase === 'main' ? Math.min(sp, l * 6) : 0, k = 1 - Math.exp(-12 * dt); f.vx += ((l > 0.02 ? (dx / l) * v : 0) - f.vx) * k; f.vz += ((l > 0.02 ? (dz / l) * v : 0) - f.vz) * k; f.x += f.vx * dt; f.z += f.vz * dt; this.bounds(f);
    f.yaw += clamp(angDiff(b.off ? (d * PI) / 2 : Math.atan2(b.x - f.x, b.z - f.z), f.yaw), -8 * dt, 8 * dt);
  }
  // Lawan membawa bola di dalam lingkaran: rebut bila sudah dekat, meluncur bila masih selangkah lagi. Tidak pernah dihitung pelanggaran.
  terjang(f, c, D) {
    const K = KIPER_LV[f.level]; if (f.cd > 0 || (f.level && this.kebal(c))) return false; // kiper Normal dan Ganas menunggu trik lawan selesai
    if (D < 2.2) f.luncur ??= this.rnd() < K.sleding; const m = f.luncur && D > 0.9 && D < 2.2 ? 'sleding' : D < 1 ? 'rebut' : ''; if (!m) return false;
    f.luncur = null; f.save = this.rnd() < K.berhasil; const T = m === 'sleding' ? D / 6 : 0.08; f.yaw = Math.atan2(c.x + c.vx * T - f.x, c.z + c.vz * T - f.z); this.set(f, m, '', m === 'rebut' ? REBUT.dur : SLEDING.dur); return true;
  }
  halau(f) { // tembakan dari dekat mengenai badan kiper yang sedang menerjang
    const b = this.b, d = this.dir(f.team); if (!f.save || f.done.b || b.own >= 0 || !b.sh || b.sh.team === f.team || b.vx * d > 0 || b.y > 1.5 || Math.hypot(b.x - f.x, b.z - f.z) > 0.85) return false;
    f.done.b = f.done.h = 1; f.stat.tepis++; const by = b.sh.by; Object.assign(b, { vx: d * (3 + this.rnd() * 3), vz: (this.rnd() - 0.5) * 9, vy: 2 + this.rnd() * 2, sh: null, last: f.i, to: -1, pas: false }); b.id++; this.emit('tepis', f.i, by, b.x, b.y, b.z); return true;
  }
  k_gkrebut(f, dt) {
    const b = this.b; this.halau(f); if (f.t < REBUT.hit) { f.vx = Math.sin(f.yaw) * 2.8; f.vz = Math.cos(f.yaw) * 2.8; } this.slide(f, dt, 8);
    if (f.t >= REBUT.hit && this.once(f, 'h')) {
      const c = b.own >= 0 ? this.f[b.own] : null;
      if (c && c.team !== f.team && f.save && !this.kebal(c) && this.dist(f, c) < REBUT.range + 0.1) { f.stat.rebut++; c.cd = 0.8; this.set(c, 'hit', 'gut', 0.42); this.emit('rebut', f.i, c.i); this.take(f); this.pegang(f); return; }
      if (!c && !b.off && b.mag < 0 && b.y < 1 && Math.hypot(b.x - f.x, b.z - f.z) < REBUT.range) { this.take(f); this.pegang(f); return; }
      this.emit('gagal', f.i);
    }
    if (f.t >= REBUT.dur) { f.cd = KIPER_LV[f.level].pulih; this.set(f, 'free'); }
  }
  k_gksleding(f, dt) {
    const b = this.b; this.halau(f); if (f.t < SLEDING.aktif) { const v = SLEDING.v * (1 - (f.t / SLEDING.aktif) * 0.45); f.vx = Math.sin(f.yaw) * v; f.vz = Math.cos(f.yaw) * v; } this.slide(f, dt, 7);
    if (f.t > 0.08 && f.t < SLEDING.aktif && !f.done.h) {
      const c = b.own >= 0 ? this.f[b.own] : null;
      if (c && c.team !== f.team && this.dist(f, c) < SLEDING.range && this.facing(f, c, 80)) {
        f.done.h = 1; if (!f.save || this.kebal(c)) { if (c.st === 'trik') this.style(c, 8); this.emit('gagal', f.i); }
        else { f.stat.rebut++; this.lepas(Math.sin(f.yaw) * 5, 2.2, Math.cos(f.yaw) * 5 + (this.rnd() - 0.5) * 3); this.knock(c, f.yaw, 2.4, false); this.emit('sleding', f.i, c.i); }
      } else if (!c && !b.off && b.mag < 0 && b.y < 0.6 && Math.hypot(b.x - f.x, b.z - f.z) < 0.9) { f.done.h = 1; const d = this.dir(f.team); Object.assign(b, { vx: d * 6, vz: Math.cos(f.yaw) * 5, vy: 1.5, last: f.i, sh: null, to: -1, pas: false }); b.id++; this.emit('sapu', f.i); }
    }
    if (f.t >= SLEDING.dur) { f.cd = KIPER_LV[f.level].pulih * 0.5; this.set(f, 'free'); }
  }
  nilaiTepis(f, T, zc, y) { // peluang kiper menepis: jarak, sudut, dan jenis tembakan
    const b = this.b, s = b.sh; f.sv = b.id; let p = [0.74, 0.83, 0.9][f.level] - (Math.abs(zc - f.z) > 0.95 ? 0.16 : 0) - (T < 0.3 && !f.siaga ? 0.18 : 0) + (f.siaga ? [0, 0.04, 0.08][f.level] : 0) - (s?.acro ? 0.12 : 0) - (s?.sup ? 0.3 : 0) - (y > 1.5 ? 0.08 : 0);
    if (this.emas) p *= clamp(1 - (this.emasT - 20) / 80, 0.3, 1); // gol emas: kiper makin lelah supaya laga pasti selesai
    if (this.padam > 0) p *= KELABAKAN; f.spk = f.met >= 100; if (f.spk) p = s?.sup ? 0.7 : 0.97; return this.rnd() < p;
  }
  pegang(f) { f.vx = f.vz = 0; f.hold = 0.8 + this.rnd() * 0.7; this.set(f, 'gkpegang'); }
  k_gktepis(f, dt) {
    const b = this.b, d = this.dir(f.team); if (f.t < 0.36) f.z = clamp(f.z + (f.gz - f.z) * (1 - Math.exp(-13 * dt)), -HW + 0.4, HW - 0.4);
    if (f.save && !f.done.s && b.own < 0 && b.id === f.sv && (b.x - (f.x + d * 0.35)) * d < Math.abs(b.vx) * dt * 1.5) {
      f.done.s = 1; f.stat.tepis++; f.met = Math.min(100, f.met + 24); const sp = Math.hypot(b.vx, b.vz), by = b.sh?.by ?? -1;
      if (f.spk || (sp < 14.5 && !b.sh?.sup && this.rnd() < 0.5)) { this.take(f); this.emit('tangkap', f.i, by); }
      else { Object.assign(b, { x: f.x + d * 0.5, vx: d * (3.5 + this.rnd() * 4), vz: (this.rnd() - 0.5) * 9, vy: 2 + this.rnd() * 3, sh: null, last: f.i, to: -1, pas: false }); b.id++; f.cd = 0.5; this.emit('tepis', f.i, by, b.x, b.y, b.z); }
    }
    if (f.t >= f.dur) { if (b.own === f.i) this.pegang(f); else this.set(f, 'free'); }
  }
  k_gkpegang(f, dt, press, play) { if (this.b.own !== f.i) { this.set(f, 'free'); return; } f.yaw += clamp(angDiff((this.dir(f.team) * PI) / 2, f.yaw), -8 * dt, 8 * dt); if (play && f.t > f.hold) this.set(f, 'gklempar', '', 0.6); }
  k_gklempar(f, dt, press, play) {
    if (this.once(f, 'p')) { let m = null, bs = -9; for (const o of this.lap) if (o.team === f.team && !o.gk && !LAID.has(o.st)) { const q = this.nearFoe(o), s = Math.min(4, q ? this.dist(o, q) : 4) + (o.x - f.x) * this.dir(f.team) * 0.12 + (o.bot ? 0 : 0.6) + this.rnd(); if (s > bs) { bs = s; m = o; } } f.want = m ? m.i : undefined; if (m) f.yaw = Math.atan2(m.x - f.x, m.z - f.z); }
    if (play && f.t > 0.3 && this.b.own === f.i && this.once(f, 'k')) { f.ax = Math.sin(f.yaw); f.az = Math.cos(f.yaw); const m = f.want !== undefined ? this.f[f.want] : null; this.oper(f, !m || this.dist(f, m) > 5.5); f.cd = 0.9; } if (f.t >= f.dur) this.set(f, 'free');
  }
  k_seleb(f, dt) { this.slide(f, dt, 5); }
  k_sedih(f, dt) { this.slide(f, dt, 5); } // tanpa ini sisa kecepatan saat gol tidak pernah habis: badannya digambar maju-mundur (bergetar)

  // ---------- bola
  carry() { // bola menempel pada penguasanya
    const b = this.b; if (b.own < 0) return; const f = this.f[b.own]; if (!HOLD.has(f.st)) { this.lepas((this.rnd() - 0.5) * 3, 1.5, (this.rnd() - 0.5) * 3); return; }
    const p = f.st === 'trik' ? ballPath(f.mv, f.t, TRIK[f.mv].dur, f.c.body.h, f.sd) : f.st === 'spesial' ? ballPath(f.mv, f.t, SPESIAL[f.mv].dur, f.c.body.h, f.sd) : f.gk ? [0, f.st === 'gklempar' ? 1.5 : 1.05, 0.4] : f.st === 'sepak' ? [0.1, BR, 0.48] : dribble(clamp(Math.hypot(f.vx, f.vz) / 4.5, 0, 1), this.time), c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    b.x = clamp(f.x + c * p[0] + s * p[2], -HL + BR, HL - BR); b.z = clamp(f.z - s * p[0] + c * p[2], -HW + BR, HW - BR); b.y = p[1]; b.vx = f.vx; b.vz = f.vz; b.vy = 0;
  }
  tickBola(dt) {
    const b = this.b; if (b.off) return; this.carry(); if (b.own >= 0) return; if (b.sh && (b.sh.t += dt) > 2.2) b.sh = null;
    if (b.mag >= 0) { const f = this.f[b.mag], rem = f.st === 'udara' ? UDARA[f.mv].hit - f.t : -1; if (rem < -0.05) b.mag = -1; else { const s = f.mv === 'salto' ? -0.1 : 0.32, k = Math.min(1, dt / Math.max(dt, rem)), y = f.mv === 'sundul' ? f.c.body.h * 0.97 : UDARA[f.mv].y; b.x += (f.x + Math.sin(f.yaw) * s - b.x) * k; b.y += (y - b.y) * k; b.z += (f.z + Math.cos(f.yaw) * s - b.z) * k; return; } }
    const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy, b.vz) * dt) / 0.12)), h = dt / n; for (let i = 0; i < n; i++) if (this.gerak(b, h)) return; if (this.phase === 'main') this.pungut();
  }
  gerak(b, h) { // satu langkah kecil: gravitasi, pantulan tanah, pagar, jaring atap, tiang, garis gawang
    b.vy -= GRAV * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; const sp = Math.hypot(b.vx, b.vz), ax = Math.abs(b.x), dalam = ax > HL || (ax > HL - BR && Math.abs(b.z) < GW && b.y < GH);
    if (b.y < BR) { b.y = BR; if (b.vy < -1.2) { if (b.vy < -2.5) this.emit('pantul', b.x, b.z, Math.min(1, -b.vy / 8)); b.vy *= -0.58; b.vx *= 0.9; b.vz *= 0.9; } else b.vy = 0; }
    if (b.y <= BR + 0.01) { const k = Math.max(0, sp - (this.phase === 'gol' ? 6 : 2.5) * h) / (sp || 1); b.vx *= k; b.vz *= k; } if (b.y > ROOF) { b.y = ROOF; b.vy = -Math.abs(b.vy) * 0.5; this.emit('pagar', b.x, b.y, b.z, 0.3, 0, 0); }
    const pagar = (wx, wz, v) => { if (v > 1.5) { b.wall++; b.id++; this.emit('pagar', b.x, b.y, b.z, Math.min(1, v / 14), wx, wz); } };
    if (dalam) { // di dalam gawang: jaring menahan bola
      if (ax > HL + BR && this.phase === 'main') { this.gol(b.x > 0 ? 0 : 1); return true; }
      if (ax > HL) { if (ax > HL + GD - BR) { b.x = sgn(b.x) * (HL + GD - BR); b.vx *= -0.12; b.vz *= 0.3; b.vy *= 0.4; } if (Math.abs(b.z) > GW - BR) { b.z = sgn(b.z) * (GW - BR); b.vz *= -0.2; } if (b.y > GH - BR) { b.y = GH - BR; b.vy *= -0.2; } } return false;
    }
    if (Math.abs(b.z) > HW - BR) { const v = Math.abs(b.vz); b.z = sgn(b.z) * (HW - BR); b.vz *= -0.76; pagar(0, sgn(b.z), v); }
    if (ax > HL - BR) { const v = Math.abs(b.vx), s = sgn(b.x), post = b.y < GH + 0.15 && Math.abs(Math.abs(b.z) - GW) < 0.16, bar = Math.abs(b.y - GH) < 0.17 && Math.abs(b.z) < GW; b.x = s * (HL - BR); b.vx *= -0.76; if (post) b.vz += sgn(b.z) * sgn(Math.abs(b.z) - GW) * 1.5; if (bar) b.vy += 2; if (post || bar) this.emit('tiang', b.x, b.y, b.z); pagar(s, 0, v); }
    if (b.sh && sp > 9) for (const f of this.f) { // tembakan menghantam badan lawan
      if (f.team === b.sh.team || f.gk || LAID.has(f.st) || f.st === 'kecoh' || b.y > f.c.body.h || Math.hypot(b.x - f.x, b.z - f.z) > 0.36) continue;
      if (b.sh.sup) { if (!b.sh.hit[f.i]) { b.sh.hit[f.i] = 1; this.knock(f, Math.atan2(b.vx, b.vz), 4, false); this.emit('terjang', f.i); } continue; }
      const a = Math.atan2(b.x - f.x, b.z - f.z) + (this.rnd() - 0.5), v = sp * 0.42; Object.assign(b, { vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: 1.5 + this.rnd() * 2.5, sh: null, last: f.i }); b.id++; f.cd = 0.35; this.emit('blok', f.i, b.x, b.y, b.z); if (f.st === 'free') this.set(f, 'hit', 'gut', 0.4); break;
    }
    return false;
  }
  pungut() { // pemain terdekat menguasai bola liar
    const b = this.b, sp = Math.hypot(b.vx, b.vz); let best = null, bd = 9; if (b.mag >= 0) return;
    for (const f of this.f) { if (f.cd > 0 || f.gk || f.st !== 'free') continue; const mine = b.to === f.i, d = Math.hypot(b.x - f.x, b.z - f.z); if (d > (mine ? 0.85 : 0.6) || b.y > 1.35 || (b.y > 0.95 && b.vy > 1) || (b.sh && (sp > 9 || (b.sh.team === f.team && b.sh.t < 0.5)))) continue; if (d - (mine ? 0.25 : 0) < bd) { bd = d; best = f; } }
    if (!best) return; const y = b.y, pas = b.pas && b.last >= 0 && this.f[b.last].team !== best.team; this.take(best); if (pas) { best.stat.rebut++; this.style(best, 6); this.emit('potong', best.i); } else if (y > 0.85) this.emit('dada', best.i);
  }
  gol(team) {
    const b = this.b, s = b.sh, L = b.last >= 0 ? this.f[b.last] : null, f = s && s.team === team ? this.f[s.by] : L && L.team === team ? L : null, as = f && b.as >= 0 && b.as !== f.i && this.f[b.as].team === team && this.time - b.asT < 7 ? this.f[b.as] : null;
    this.sc[team]++; this.con = 1 - team; this.phase = 'gol'; this.pt = 0;
    const tag = !f ? 'GOL BUNUH DIRI' : s?.sup ? 'TENDANGAN SUPER' : s?.acro ? { salto: 'GOL SALTO', voli: 'GOL VOLI', sundul: 'SUNDULAN MAUT' }[s.acro] : b.wall ? 'GOL PANTULAN' : s && s.dist > 8.5 ? 'GOL JARAK JAUH' : '';
    if (f) { f.stat.gol++; this.style(f, 15 + (s?.acro || b.wall ? 12 : 0)); } if (as) { as.stat.assist++; this.style(as, 12); } this.emit('gol', team, f ? f.i : -1, as ? as.i : -1, tag, this.sc[0], this.sc[1], b.x, b.z); b.sh = null;
    for (const q of this.f) { q.press.length = 0; q.in.x = q.in.z = 0; if (q.out > 0 || LAID.has(q.st) || q.st === 'gktepis') continue; q.vx *= 0.4; q.vz *= 0.4; q.y = 0; if (q.team !== team) this.set(q, 'sedih'); else { q.yaw = PI; this.set(q, 'seleb', q === f ? 'utama' : ['lompat', 'pesawat', 'joget'][q.i % 3]); } }
  }

  snapshot() {
    const r = (v) => Math.round(v * 1000) / 1000, b = this.b, fight = this.phase === 'fight';
    return { T: r(this.clock), t: r(this.time), ph: this.phase, pt: r(this.pt), sc: this.sc, gl: this.padam > 0 ? 1 : 0, em: this.emas ? 1 : 0, rt: fight ? Math.max(0, Math.ceil(T_RUSUH - this.pt)) : 0,
      f: this.f.map((f) => [r(f.x), r(f.y), r(f.z), r(f.yaw), r(f.vx), r(f.vz), f.st, r(f.t), f.mv, f.p, f.sq, f.tp, r(Math.max(0, f.hp)), Math.round(f.sta), Math.round(f.met), f.item ? f.item.id : 0, f.face, f.sd,
        (f.fx.burn > 0 ? 1 : 0) | (f.fx.conf > 0 ? 2 : 0) | 4 | (f.inv > 0 ? 8 : 0) | (f.fx.pois > 0 ? 16 : 0) | (f.sup > 0 ? 32 : 0) | (f.in.block && !fight ? 64 : 0) | (f.spk && f.st === 'gktepis' ? 128 : 0) | (f.kny > 0 ? 256 : 0), f.st === 'pinned' ? r(Math.min(1, f.kick / f.need)) : 0, r(f.stat.dmg), f.stat.gol, Math.round(f.stat.gaya), f.kuning, Math.ceil(f.out)]),
      b: [r(b.x), r(b.y), r(b.z), b.own, r(b.vx), r(b.vy), r(b.vz), (b.sh?.sup ? 1 : 0) | (b.sh?.acro ? 2 : 0) | (b.off ? 4 : 0), b.sh ? b.sh.by : -1],
      it: this.items.map((i) => [i.id, i.type, r(i.x), r(i.y), r(i.z), r(i.yaw), i.st === 'held' ? i.by : -1, i.st === 'air' ? 1 : 0]),
      bl: this.balls.map((q) => [q.id, r(q.x), r(q.y), r(q.z), 'bola', r(q.yaw)]), p: this.puddles.map((p) => [p.id, r(p.x), 0, r(p.z), p.r, r(p.t)]), e: this.ev.map((e) => e.map((v) => (typeof v === 'number' ? r(v) : v))) };
  }
}
