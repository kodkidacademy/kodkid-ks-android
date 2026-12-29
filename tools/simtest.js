// Uji simulasi tanpa grafis: puluhan pertandingan bot. Cek laga selesai, state waras, RUSUH muncul, dan skor tidak berubah saat RUSUH.
import { Match } from '../shared/match.js';
import { botThink } from '../shared/bot.js';
import { CHARS } from '../shared/characters.js';
import { HL, HW, GD, GW, ROOF } from '../shared/moves.js';

const N = +(process.argv[2] || 40), AWAL = +(process.argv[3] || 0), ev = {}, st = {}, how = {}, gol = [], tag = {}; let bad = 0, rusuh = 0, main = 0, shots = 0, saves = 0, own = [0, 0], spes = {}, merah = 0;
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const salah = (...a) => { if (bad++ < 25) console.log('SALAH', ...a); };
for (let g = 0; g < N; g++) {
  const rnd = rng(AWAL + g + 1), endless = g % 8 === 7, time = [120, 180, 300][g % 3], level = g % 3, pool = [...CHARS].sort(() => rnd() - 0.5);
  const S = new Match({ endless, time, level, rnd, players: Array.from({ length: 6 }, (_, i) => ({ char: pool[(g + i) % pool.length].id, name: 'B' + i, bot: true, level })), keepers: [pool[(g + 6) % pool.length].id, pool[(g + 7) % pool.length].id] });
  let t = 0, skor = null, kar = 0; const max = endless ? 260 : 1200, macet = { x: 0, z: 0, t: 0 };
  while (t < max && !(S.phase === 'end' && S.pt > 3)) {
    for (const f of S.f) if (f.bot) botThink(S, f, 1 / 30); const ph = S.phase; S.step(1 / 30); t += 1 / 30; if (S.phase === 'main') main += 1 / 30;
    for (const e of S.ev) { ev[e[0]] = (ev[e[0]] || 0) + 1; if (e[0] === 'tembak') shots++; if (e[0] === 'tepis' || e[0] === 'tangkap') saves++; if (e[0] === 'gol') tag[e[4] || 'biasa'] = (tag[e[4] || 'biasa'] || 0) + 1; if (e[0] === 'kartu' && e[2] === 2) merah++; if (e[0] === 'spesial') spes[S.f[e[1]].char] = (spes[S.f[e[1]].char] || 0) + 1; }
    if (ph !== 'fight' && S.phase === 'fight') { rusuh++; skor = S.sc.join(); } if (S.phase === 'fight' && S.sc.join() !== skor) salah('skor berubah saat rusuh', g);
    const nk = S.f.reduce((a, f) => a + f.stat.kuning + f.stat.merah, 0); if (nk !== kar && ph !== 'langgar') salah('kartu di luar babak pelanggaran', g, ph); kar = nk; for (const t of [0, 1]) if (!S.lap.some((f) => f.team === t && !f.gk)) salah('tim kosong', g, t);
    const b = S.b; if (![b.x, b.y, b.z, b.vx, b.vy, b.vz].every(Number.isFinite)) { salah('bola NaN', g, S.phase); break; }
    if (Math.abs(b.x) > HL + GD + 0.01 || Math.abs(b.z) > HW + 0.01 || b.y > ROOF + 0.01 || (Math.abs(b.x) > HL + 0.01 && Math.abs(b.z) > GW + 0.01)) salah('bola keluar', g, S.phase, b.x.toFixed(2), b.y.toFixed(2), b.z.toFixed(2));
    if (S.phase === 'main') { if (b.own >= 0) own[S.f[b.own].team]++; if (Math.hypot(b.x - macet.x, b.z - macet.z) > 0.6) Object.assign(macet, { x: b.x, z: b.z, t }); else if (t - macet.t > 9) { salah('bola macet', g, b.own, S.f[b.own]?.st, S.f.map((f) => f.st).join()); macet.t = t; } } else macet.t = t;
    for (const f of S.f) {
      st[f.st] = (st[f.st] || 0) + 1; if (![f.x, f.y, f.z, f.yaw, f.hp, f.vx, f.met].every(Number.isFinite)) { salah('NaN', g, S.phase, f.st, f.mv, f.char); t = 1e9; break; }
      if (S.phase !== 'fight' && S.phase !== 'bubar' && f.out > 0 && f.st === 'free') salah('kartu merah ikut main', g, S.phase); if (f.st !== 'keluar' && (Math.abs(f.x) > HL || Math.abs(f.z) > HW)) salah('pemain keluar', g, f.st, f.x, f.z);
      if (f.t > 9 && S.phase !== 'masuk' && !['free', 'win', 'sedih', 'block', 'keluar'].includes(f.st)) { salah('macet', g, S.phase, f.st, f.mv, f.t.toFixed(1)); f.t = 0; }
      if (['pin', 'lock', 'mva', 'mvv', 'pinned'].includes(f.st) && S.f[f.p]?.p !== f.i) salah('pasangan rusak', g, f.st, S.f[f.p]?.st);
    }
  }
  if (!endless && S.phase !== 'end') salah('tidak selesai', g, S.sc, S.phase); if (endless && S.phase === 'end') salah('endless berakhir', g); JSON.stringify(S.snapshot());
  gol.push(S.sc.join('-')); if (S.result) how[S.result.how] = (how[S.result.how] || 0) + 1;
}
const tot = Object.values(st).reduce((a, b) => a + b, 0), m = main / 60;
console.log('masalah:', bad, '| laga', N, '| rusuh', rusuh, '| tembakan/menit', (shots / m).toFixed(1), '| tepis', saves, '| gol/menit', (ev.gol / m).toFixed(2), how);
console.log('skor', gol.join(' ')); console.log('gol', tag); console.log('penguasaan', own.map((v) => ((v / (own[0] + own[1])) * 100).toFixed(0) + '%').join(' / '));
console.log(Object.entries(st).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + ((v / tot) * 100).toFixed(1)).join(', ')); console.log(ev); console.log('gaya spesial', spes); console.log('pelanggaran/menit', ((ev.langgar || 0) / m).toFixed(2), '| merah', merah, '| sleding bersih', (ev.sleding || 0) - (ev.langgar || 0));
process.exit(bad ? 1 : 0);
