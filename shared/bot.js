// Otak bot: memilih input seperti pemain sungguhan (stick + tombol), tidak curang langsung ke state.
// Sepak bola: bolaBot. Saat RUSUH: gulatBot . Kiper saat sepak bola diatur di match.js.
import { STRIKES, HL, HW } from './moves.js';
import { angDiff, clamp } from './m3.js';

const LV = [ // santai, normal, ganas
  { react: 0.55, act: 0.45, block: 0.12, kick: 3.2, rest: 0.6, rebut: 0.35, gaya: 0.35, lari: 0.5, jauh: 5.5 },
  { react: 0.32, act: 0.7, block: 0.32, kick: 5.2, rest: 0.3, rebut: 0.6, gaya: 0.5, lari: 0.8, jauh: 6.8 },
  { react: 0.16, act: 0.95, block: 0.6, kick: 7, rest: 0.08, rebut: 0.85, gaya: 0.65, lari: 1, jauh: 7.8 },
];

export function botThink(S, f, dt) {
  if (S.phase === 'fight') return gulatBot(S, f, dt);
  if (S.phase === 'main' && !f.gk) return bolaBot(S, f, dt);
  f.in.x = f.in.z = 0; f.in.run = f.in.block = false;
}

// ---------- sepak bola
function bolaBot(S, f, dt) {
  const A = (f.ai ??= { t: 0.3, wob: S.rnd() * 9, zig: 1, zt: 0, job: 0 }), L = LV[f.level] || LV[1], I = f.in, R = S.rnd, b = S.b, d = S.dir(f.team);
  A.t -= dt; A.zt -= dt; A.wob += dt; I.block = I.a = false;
  if (f.st === 'down') { if (R() < L.kick * dt) f.press.push('a'); I.x = I.z = 0; return; }
  if (f.st === 'spesial') { const a = Math.atan2(d * HL - f.x, -f.z * 0.6); I.x = Math.sin(a) * 0.8; I.z = Math.cos(a) * 0.8; return; }
  if (f.st !== 'free') return;
  const go = (x, z, run) => { const dx = x - f.x, dz = z - f.z, l = Math.hypot(dx, dz), k = l < 0.25 ? 0 : Math.min(1, l / 0.8); I.x = l ? (dx / l) * k : 0; I.z = l ? (dz / l) * k : 0; I.run = !!run && l > 1.2 && f.sta > 18; return l; };
  const tekan = (p, x = 0, z = 0) => { I.x = x; I.z = z; f.press.push(p); };
  const me = b.own === f.i, c = b.own >= 0 ? S.f[b.own] : null, mates = S.lap.filter((o) => o.team === f.team && !o.gk && o !== f), foe = S.nearFoe(f), fd = foe ? S.dist(f, foe) : 99, gx = d * HL;

  if (me) { // ---------- menggiring bola
    const dg = Math.hypot(gx - f.x, f.z), depan = S.lap.filter((o) => o.team !== f.team && !o.gk && (o.x - f.x) * d > -0.4 && S.dist(f, o) < 2.8 && !['fall', 'down', 'kecoh', 'freeze', 'greed', 'makan', 'hadang', 'rapat', 'dizzy'].includes(o.st)), jalur = !S.lap.some((o) => o.team !== f.team && !o.gk && (o.x - f.x) * d > 0.3 && Math.abs(o.z - f.z * (1 - (o.x - f.x) / (gx - f.x || 1))) < 0.45 && S.dist(f, o) < dg);
    if (A.zt <= 0) { A.zt = 0.7 + R() * 0.9; A.zig = f.z > HW - 1.8 ? -1 : f.z < 1.8 - HW ? 1 : foe && depan.length ? (foe.z > f.z ? -1 : 1) : R() < 0.5 ? -1 : 1; }
    let a = Math.atan2(gx - f.x, -f.z * (dg < 6 ? 1 : 0.35)); if (depan.length) a += (d > 0 ? -1 : 1) * A.zig * 0.75; I.x = Math.sin(a); I.z = Math.cos(a); I.run = f.sta > 25 && R() < L.lari && (fd > 2.2 || dg > 5);
    if (A.t > 0) return; A.t = L.react * (0.6 + R() * 0.8);
    const call = S.call && S.f[S.call.i]; if (call && call.team === f.team && call !== f && R() < 0.85) { tekan('g'); return; }
    if (f.sup > 0 && (dg < 9.5 || f.sup < 1.5) && (jalur || R() < 0.5)) { tekan('a', 0, (R() < 0.5 ? -1 : 1) * 0.6); return; }
    if (f.met >= 100 && fd < 3 && R() < 0.8) { tekan('s', Math.sin(a), Math.cos(a)); return; }
    if (dg < L.jauh && (jalur || dg < 3) && R() < 0.35 + (L.jauh - dg) * 0.13) { tekan('a', 0, R() < 0.6 ? (R() < 0.5 ? -1 : 1) * 0.7 : 0); return; }
    const bebas = mates.filter((o) => { const q = S.nearFoe(o); return (!q || S.dist(q, o) > 1.6) && !['fall', 'down'].includes(o.st); }).sort((p, q) => (q.x - p.x) * d - (p.bot - q.bot) * 1.5)[0];
    if (fd < 1.7 && depan.length) { const r = R();
      if (r < L.gaya) { const k = R(); if (k < 0.3) tekan('u', d * 0.9, 0.1); else if (k < 0.55) tekan('u', 0, A.zig); else if (k < 0.75) tekan('u', -d, 0.1); else { I.run = true; f.press.push('u'); I.x = d * 0.9; I.z = 0.1; } return; }
      if (bebas && r < L.gaya + 0.35) { const q = Math.atan2(bebas.x - f.x, bebas.z - f.z); tekan(R() < 0.25 ? 'b' : 'g', Math.sin(q), Math.cos(q)); return; } }
    if (bebas && (bebas.x - f.x) * d > 1.5 && R() < 0.2) { const q = Math.atan2(bebas.x - f.x, bebas.z - f.z); tekan(dg < 7 && R() < 0.4 ? 'b' : 'g', Math.sin(q), Math.cos(q)); return; }
    if (fd > 4 && f.met < 100 && R() < 0.05) tekan('t'); return;
  }

  // titik bola sebentar lagi
  const T = clamp(Math.hypot(b.x - f.x, b.z - f.z) / 6, 0, 0.8), px = clamp(b.x + (b.own < 0 ? b.vx * T : 0), -HL + 0.4, HL - 0.4), pz = clamp(b.z + (b.own < 0 ? b.vz * T : 0), -HW + 0.4, HW - 0.4), D = Math.hypot(b.x - f.x, b.z - f.z);
  const urut = [f, ...mates].filter((o) => !['fall', 'down'].includes(o.st)).sort((p, q) => Math.hypot(p.x - px, p.z - pz) - Math.hypot(q.x - px, q.z - pz)), giliran = urut.indexOf(f);

  if (b.own < 0 && !b.off) { // ---------- bola liar
    const q = S.ahead(0.2), dq = Math.hypot(q.x - f.x, q.z - f.z); if (b.to !== -1 && S.f[b.to].team === f.team && b.to !== f.i && giliran > 0) { dukung(S, f, A, go, d); return; }
    if ((b.y > 0.7 || q.y > 0.8) && dq < 1.25 && Math.hypot(gx - f.x, f.z) < 8 && A.t <= 0 && (!b.sh || b.sh.team === f.team)) { A.t = 0.3; if (R() < L.act) { f.press.push(R() < 0.3 ? 'u' : 'a'); I.z = R() - 0.5; return; } }
    if (giliran === 0 || b.to === f.i) { go(px, pz, D > 1.4); return; } if (giliran === 1 && D > 3) { go(px - d * 2, pz * 0.6, true); return; } dukung(S, f, A, go, d); return;
  }
  if (c && c.team === f.team) { dukung(S, f, A, go, d); return; }
  if (c) { // ---------- bertahan
    if (c.gk) { const k = f.i % 3; go(c.x + (c.team ? -1 : 1) * (4 + k * 1.6), (k - 1) * 3.2, false); return; }
    if (giliran === 0) { // penekan
      const ux = -d * HL - c.x, uz = -c.z, l = Math.hypot(ux, uz) || 1, off = D > 2 ? 0.7 : 0.35; go(c.x + (ux / l) * off + c.vx * 0.2, c.z + (uz / l) * off + c.vz * 0.2, D > 1.3); if (D < 1.4) I.block = R() < 0.6;
      if (A.t <= 0 && f.cd <= 0) { if (D < 1.1) { A.t = L.react + R() * 0.5; if (R() < L.rebut) f.press.push('a'); } else if (D < 2.1 && I.run && R() < 0.05 + L.rebut * 0.09 && (!S.kotor(f, c) || f.team === S.bebasHukum || R() < (f.kuning || f.team === S.merah ? 0.08 : 0.24))) { A.t = 1.6; f.press.push('u'); } else A.t = 0.12; } return; }
    if (giliran === 1) { const k = 0.42; go(c.x + (-d * HL - c.x) * k, c.z * (1 - k), Math.abs(f.x - c.x) > 4); return; } // menutup jalur ke gawang
    const m = S.lap.filter((o) => o.team !== f.team && !o.gk && o !== c).sort((p, q) => S.dist(p, f) - S.dist(q, f))[0]; if (m) go(m.x - d * 0.9, m.z * 0.88, false); return;
  }
  go(-d * 3, (f.i % 3) * 2.5 - 2.5, false);
}
// mencari ruang kosong saat tim menguasai bola
function dukung(S, f, A, go, d) {
  const b = S.b, k = [...S.lap].filter((o) => o.team === f.team && !o.gk && o.i !== b.own).sort((p, q) => (q.x - p.x) * d).indexOf(f), sisi = b.z > 0 ? -1 : 1, w = Math.sin(A.wob * 0.7) * 0.8;
  if (k <= 0) go(clamp(b.x + d * 4.2, -HL + 1.6, HL - 1.6), sisi * 2.6 + w, true); else go(clamp(b.x - d * 2.4, -HL + 2, HL - 2), -sisi * 2.4 + w, Math.abs(f.x - b.x) > 5);
}

// ---------- gulat saat RUSUH (tanpa ring)
function gulatBot(sim, f, dt) {
  const b = (f.ai ??= { t: 0, plan: 'fight', pt: 0, tgt: -1, mash: 0, blk: 0, wob: 0 }), L = LV[f.level] || LV[1], I = f.in, R = sim.rnd;
  b.t -= dt; b.pt -= dt; b.blk -= dt; I.block = b.blk > 0;
  if (f.st === 'pinned' || f.st === 'down') { b.mash += dt * L.kick * (0.6 + R() * 0.8); if (b.mash > 1) { b.mash = 0; f.press.push('a'); } I.x = I.z = 0; return; }
  if (f.st === 'lock') {
    if (f.mv === 'v') { if (f.t > 0.25 && f.ctr > 0 && R() < L.block * dt * 2.5) f.press.push('b'); return; }
    if (b.t > 0) return; b.t = L.react + R() * 0.35; const r = R();
    if (r < 0.2) f.press.push('a'); else { const a = f.yaw + (r < 0.5 ? 0 : r < 0.72 ? Math.PI : r < 0.85 ? Math.PI / 2 : 0); if (r < 0.85) { I.x = Math.sin(a); I.z = Math.cos(a); } else I.x = I.z = 0; f.press.push('g'); } return;
  }
  if (f.st !== 'free' && f.st !== 'block') return;
  const go = (x, z, run) => { const dx = x - f.x, dz = z - f.z, l = Math.hypot(dx, dz) || 1; I.x = dx / l; I.z = dz / l; I.run = !!run && l > 1.8; return l; };
  let T = sim.f[b.tgt]; if (!T || !sim.foe(f, T) || b.pt <= 0) {
    let best = null, bs = 1e9; for (const o of sim.f) if (sim.foe(f, o)) { const n = sim.f.filter((q) => q !== f && q.ai?.tgt === o.i).length, s = sim.dist(f, o) + R() * 2.5 + (o.hp / o.max) * 1.2 + n * 1.6; if (s < bs) { bs = s; best = o; } }
    T = best; b.tgt = T ? T.i : -1; b.pt = 2.5 + R() * 3; b.plan = !f.item && R() < 0.3 ? 'item' : 'fight'; b.side = R() < 0.5 ? -1 : 1;
  }
  if (!T) { I.x = I.z = 0; return; }
  if (b.plan === 'item' && !f.item) { let it = null, bd = 4.5; for (const q of sim.items) if (q.st === 'rest') { const d = Math.hypot(q.x - f.x, q.z - f.z); if (d < bd) { bd = d; it = q; } } if (!it) b.plan = 'fight'; else { if (go(it.x, it.z, bd > 2) < 0.9 && b.t <= 0) { b.t = 0.4; f.press.push('u'); b.plan = 'fight'; } return; } }
  const d = sim.dist(f, T), down = T.st === 'down', threat = sim.f.find((o) => sim.foe(f, o) && o.st === 'strike' && o.t < STRIKES[o.mv].hit && sim.dist(f, o) < 1.7);
  if (threat && b.blk <= 0 && !f.item && R() < L.block * dt * 9) { b.blk = 0.35 + R() * 0.3; I.block = true; I.x = I.z = 0; return; }
  b.wob += dt; const want = down ? 0.75 : f.item ? 1.15 : 0.95; // mendekat, sedikit memutar supaya tidak lurus seperti robot
  if (d > want) { const a = Math.atan2(T.x - f.x, T.z - f.z) + (d < 3 && !down ? b.side * 0.45 * Math.sin(b.wob * 1.3) : 0); I.x = Math.sin(a); I.z = Math.cos(a); I.run = d > 2.6 && f.sta > 30; } else { I.run = false; const s = Math.sin(b.wob * 2.1) > 0.6 && !down ? 0.5 : 0; I.x = Math.cos(f.yaw) * s * b.side; I.z = -Math.sin(f.yaw) * s * b.side; }
  if (b.t > 0) return;
  if (f.met >= 100 && d < (['dokter', 'koruptor', 'nasgor', 'gorengan', 'pegawai'].includes(f.char) ? 1.9 : 4.5) && !down && R() < 0.7) { f.press.push('s'); b.t = 1; return; }
  const run = Math.hypot(f.vx, f.vz) > 3.1; if (run && d < 1.7 && !down && Math.abs(angDiff(Math.atan2(T.x - f.x, T.z - f.z), f.yaw)) < 0.6) { f.press.push(R() < 0.75 ? 'a' : 'g'); b.t = L.react; return; }
  if (d > 1.45) { if (f.item && d > 2 && d < 4 && R() < 0.06) { f.press.push('g'); b.t = 0.8; } return; }
  b.t = L.react + R() * (L.rest + 0.25); if (R() > L.act) return;
  if (down) { if (!f.item && T.hp < T.max * 0.5 && R() < 0.5) f.press.push('u'); else f.press.push(R() < 0.7 ? 'a' : 'g'); return; }
  if (f.item) { f.press.push('a'); return; } f.press.push(R() < (T.st === 'dizzy' || T.st === 'greed' ? 0.8 : 0.36) ? 'g' : 'a'); if (R() < 0.5) b.t *= 0.5;
}
