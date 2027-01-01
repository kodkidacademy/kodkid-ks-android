// Mesin gulat (cengkeraman, bantingan, pin, jurus), disesuaikan untuk lapangan datar berpagar. Dipakai saat momen RUSUH!.
import { STRIKES, PAIRS, SPECIALS, ITEMS, DUR, RADIUS, LOCK_D, HL, HW } from './moves.js';
import { clamp, angDiff, D2R } from './m3.js';

const LYING = new Set(['down', 'pinned']), SAFE = new Set(['mva', 'mvv', 'win', 'lose', 'getup']), AIR = new Set(['spc']);
const KENYANG = 4.5; // detik lari melambat setelah menghabiskan ompreng
const LX = HL - 0.35, LZ = HW - 0.35; // batas pusat badan

const SOLID = new Set(['free', 'block', 'strike', 'hit', 'dizzy', 'taunt', 'miss', 'pick', 'throw', 'greed', 'makan', 'hadang', 'rapat', 'freeze', 'spc', 'whip', 'shove', 'mundur', 'sepak', 'udara', 'rebut', 'kecoh', 'gktepis', 'gkpegang', 'gklempar']);

export class Fight {
  // ---------- aturan dasar: batas lapangan, kawan/lawan. Tidak ada yang tersingkir; yang habis darahnya pingsan sebentar.
  foe(a, b) { return a !== b && a.team !== b.team; }
  mortal() { return true; }
  outside(x, z) { return Math.abs(x) > HL - 0.1 || Math.abs(z) > HW - 0.1; }
  valid(x, z) { return Math.abs(x) < LX + 0.05 && Math.abs(z) < LZ + 0.05; }
  bounds(f) { const hx = Math.abs(f.x) > LX, hz = Math.abs(f.z) > LZ; f.x = clamp(f.x, -LX, LX); f.z = clamp(f.z, -LZ, LZ); return hx ? [Math.sign(f.x), 0] : hz ? [0, Math.sign(f.z)] : null; }
  ko(v, a) { if (a) a.stat.kos++; this.emit('ko', v.i, a ? a.i : -1); this.pingsan(v); }
  pingsan(v) { if (v.p >= 0) this.release(v); if (v.item) this.drop(v); v.koT = 1.6; if (LYING.has(v.st)) this.lay(v); else if (v.st !== 'fall') { v.face = 'u'; this.set(v, 'fall', 'back', DUR.fall); } }
  pinned(a, v) { a.stat.pins++; this.emit('pinwin', a.i, v.i); this.release(a); this.set(a, 'free'); this.pingsan(v); }
  use(f) { // Aksi saat RUSUH: pin lawan terkapar, ambil atau taruh barang
    const down = this.nearest(f, (o) => o.st === 'down' && o.p < 0, 1.5); if (down && !f.item) { this.pin(f, down); return true; }
    if (!f.item) { let best = null, bd = 1.2; for (const it of this.items) if (it.st === 'rest') { const d = Math.hypot(it.x - f.x, it.z - f.z); if (d < bd) { bd = d; best = it; } }
      if (!best) return false; f.yaw = Math.atan2(best.x - f.x, best.z - f.z); best.st = 'held'; best.by = f.i; f.item = best; f.vx = f.vz = 0; this.set(f, 'pick', best.type, DUR.pick); this.emit('pick', f.x, 0.5, f.z); return true; }
    const it = f.item; f.item = null; it.by = -1; it.st = 'rest'; it.y = 0; it.x = clamp(f.x + Math.sin(f.yaw) * 0.7, -LX, LX); it.z = clamp(f.z + Math.cos(f.yaw) * 0.7, -LZ, LZ); it.yaw = f.yaw; this.set(f, 'pick', 'put', DUR.pick); this.emit('place', it.x, 0, it.z, it.type); return true;
  }
  tickItems(dt) {
    for (const it of this.items) {
      it.t += dt;
      if (it.st === 'held') { const f = this.f[it.by]; it.x = f.x; it.y = 0; it.z = f.z; } else if (it.st === 'air') {
        it.vy -= 13 * dt; it.y += it.vy * dt; const nx = it.x + it.vx * dt, nz = it.z + it.vz * dt, x = clamp(nx, -LX, LX), z = clamp(nz, -LZ, LZ); if (x !== nx) it.vx *= -0.4; if (z !== nz) it.vz *= -0.4; it.x = x; it.z = z;
        if (it.own >= 0) for (const o of this.f) if (this.foe(this.f[it.own], o) && Math.hypot(o.x - it.x, o.z - it.z) < 0.6 && it.y > 0 && it.y < 2 && !LYING.has(o.st) && this.strike(this.f[it.own], o, ITEMS[it.type].dmg * 0.85, 'heavy', 'head')) { this.emit('wep', it.x, it.y, it.z, it.type); it.own = -1; it.vx *= -0.2; it.vz *= -0.2; it.vy = 2; if (--it.uses <= 0) this.breakItem(it); break; }
        if (it.st === 'air' && it.y <= 0) { it.y = 0; if (it.vy < -2.5) { it.vy *= -0.3; it.vx *= 0.5; it.vz *= 0.5; this.emit('clank', it.x, 0, it.z, it.type); } else { it.st = 'rest'; it.vx = it.vy = it.vz = 0; it.own = -1; } }
      }
    }
    this.items = this.items.filter((i) => i.st !== 'gone');
  }

  emit(type, ...a) { this.ev.push([type, ...a]); }
  set(f, st, mv = '', dur = 0) { f.st = st; f.mv = mv; f.t = 0; f.dur = dur; f.sq++; f.done = {}; if (!AIR.has(st)) f.y = 0; }
  once(f, k) { if (f.done[k]) return false; f.done[k] = 1; return true; }
  tele(f, x, z, yaw) { f.x = x; f.z = z; f.yaw = yaw; f.vx = f.vz = 0; f.tp++; }
  dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
  nearest(f, ok, max = 99) { let best = null, bd = max; for (const o of this.f) if (this.foe(f, o) && (!ok || ok(o))) { const d = this.dist(f, o); if (d < bd) { bd = d; best = o; } } return best; }
  facing(f, o, deg) { return Math.abs(angDiff(Math.atan2(o.x - f.x, o.z - f.z), f.yaw)) < deg * D2R; }
  look(f, o) { f.yaw = Math.atan2(o.x - f.x, o.z - f.z); }
  drop(f, push = 1) {
    const it = f.item; if (!it) return; f.item = null; it.by = -1; it.st = 'air'; it.x = f.x; it.z = f.z; it.y = f.y + 0.9; it.vx = Math.sin(f.yaw + 1.4) * push; it.vz = Math.cos(f.yaw + 1.4) * push; it.vy = 1; it.own = -1; it.yaw = f.yaw;
  }
  breakItem(it) { it.st = 'gone'; it.t = 0; it.by = -1; for (const f of this.f) if (f.item === it) f.item = null; this.emit('break', it.x, it.y + 0.5, it.z, it.type); }
  release(f) { // lepaskan pasangan bila salah satu terganggu
    const o = this.f[f.p]; f.p = -1; if (!o || o.p !== f.i) return; o.p = -1;
    if (o.st === 'pinned') { this.set(o, 'down', '', 0.7); } else if (['lock', 'mvv', 'mva', 'pin'].includes(o.st)) this.set(o, 'free');
  }

  // ---------- kerusakan & reaksi
  hurt(a, v, dmg) {
    dmg *= 0.6; dmg *= a ? a.c.power * a.pw * (a.sta < 12 ? 0.75 : 1) : 1; dmg = Math.min(dmg, Math.max(0, v.hp));
    v.hp -= dmg; v.lastHit = 0; v.met = Math.min(100, v.met + dmg * 0.7);
    if (a) { a.stat.dmg += dmg; a.met = Math.min(100, a.met + dmg * 1.15 + 1); v.by = a.i; }
    if (!this.mortal(v) && v.hp < 1) v.hp = 1;
    return dmg;
  }
  strike(a, v, dmg, r, at, power = 1) { // hasil: kena / ditangkis
    if (v.inv > 0 || SAFE.has(v.st) || v.st === 'gone') return false;
    const ang = Math.atan2(v.x - a.x, v.z - a.z), behind = Math.abs(angDiff(ang, v.yaw)) < 1.2;
    if (v.st === 'block' && !behind && r !== 'down') {
      const perfect = v.t < 0.22; this.emit('blocked', v.x, v.y + 1.2, v.z, perfect ? 1 : 0);
      if (perfect) { v.met = Math.min(100, v.met + 8); if (a.st === 'strike') this.set(a, 'hit', 'gut', DUR.heavy); return true; }
      this.hurt(a, v, dmg * 0.2); v.vx += Math.sin(ang) * 1.6; v.vz += Math.cos(ang) * 1.6; v.sta -= dmg * 2; if (v.sta <= 0) { v.sta = 20; this.set(v, 'dizzy', '', 1.4); } return true;
    }
    const heavyKO = this.mortal(v) && v.hp <= 0.5 && dmg >= 9;
    const got = this.hurt(a, v, dmg); this.emit('hit', v.x, v.y + (LYING.has(v.st) ? 0.3 : at === 'gut' ? 1.05 : 1.5), v.z, r, at, Math.round(got), v.i, a.i);
    if (heavyKO) return this.ko(v, a), true;
    if (LYING.has(v.st)) { if (v.st === 'pinned') this.release(v); v.sq++; v.mv = 'jolt'; v.t = Math.max(0, v.t - 0.35); v.st = 'down'; return true; }
    if (v.st === 'spc' && r === 'light') return true; // kebal pukulan ringan saat jurus spesial
    if (v.p >= 0) { if (v.st === 'lock' && r === 'light') { v.stun += dmg; return true; } this.release(v); }
    v.stun += dmg * (r === 'light' ? 1.5 : 1);
    if (r === 'launch' || (r === 'heavy' && (v.hp < v.max * 0.35 || v.stun > 26))) this.knock(v, ang, (r === 'launch' ? 4.6 : 2.8) * power, behind);
    else if (v.stun > 30) { v.stun = 0; this.set(v, 'dizzy', '', 1.7); if (v.item) this.drop(v); }
    else { v.vx = Math.sin(ang) * (r === 'heavy' ? 2.6 : 1.3); v.vz = Math.cos(ang) * (r === 'heavy' ? 2.6 : 1.3); this.set(v, 'hit', behind ? 'back' : at, r === 'heavy' ? DUR.heavy : DUR.hit); if (r === 'heavy' && v.item) this.drop(v); }
    return true;
  }
  knock(v, ang, sp, behind) {
    if (v.item) this.drop(v, 2); if (v.p >= 0) this.release(v);
    v.vx = Math.sin(ang) * sp; v.vz = Math.cos(ang) * sp; v.yaw = behind ? ang : ang + Math.PI; v.face = behind ? 'd' : 'u'; v.stun = 0;
    this.set(v, 'fall', behind ? 'front' : 'back', DUR.fall);
  }
  lay(v, extra = 0) { if (v.koT) { extra += v.koT; v.koT = 0; v.ko = undefined; v.hp = Math.round(v.max * 0.5); } const low = 1 - v.hp / v.max; this.set(v, 'down', '', 1.1 + low * 2.0 + extra); }

  // ---------- langkah utama

  tick(f, dt) {
    f.t += dt; f.inv = Math.max(0, f.inv - dt); f.lastHit += dt; f.comboT -= dt; if (f.comboT <= 0) f.combo = 0;
    f.stun = Math.max(0, f.stun - 7 * dt);
    if (f.st === 'gone') return;
    if (f.alive) {
      const x = f.fx; x.slip = Math.max(0, x.slip - dt); x.conf = Math.max(0, x.conf - dt);
      if (x.burn > 0) { x.burn -= dt; f.hp = Math.max(1, f.hp - 2.6 * dt); }
      if (x.pois > 0) { x.pois -= dt; f.hp = Math.max(1, f.hp - 2.2 * dt); }
      const run = f.st === 'free' && f.in.run && Math.hypot(f.vx, f.vz) > 2.4;
      f.sta = clamp(f.sta + (run ? -13 : f.st === 'free' ? 15 : 7) * dt, 0, 100);
      if (!this.mortal(f)) { if (f.lastHit > 3) f.hp = Math.min(f.max, f.hp + 9 * dt); } else if (f.lastHit > 6) f.hp = Math.min(f.max * 0.5 > f.hp ? f.max * 0.5 : f.hp, f.hp + 0.8 * dt);
    }
    const can = this.phase === 'fight' && f.alive, press = can ? f.press.splice(0) : (f.press.length = 0, []);
    const h = this['st_' + f.st]; if (h) h.call(this, f, dt, press);
  }
  slide(f, dt, fr) { const k = Math.exp(-fr * dt); f.x += f.vx * dt; f.z += f.vz * dt; f.vx *= k; f.vz *= k; return this.bounds(f); }
  input(f) { let { x, z } = f.in; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } if (f.fx.conf > 0) { x = -x; z = -z; } return [x, z, Math.min(l, 1)]; }

  st_free(f, dt, press) {
    const ok = this.phase === 'fight' && f.alive, [ix, iz, il] = ok ? this.input(f) : [0, 0, 0];
    const run = f.in.run && il > 0.5 && f.sta > 4, sp = (run ? 4.5 : 1.95) * f.c.speed * (f.item ? 0.84 : 1) * (f.hp < f.max * 0.2 ? 0.9 : 1), k = 1 - Math.exp(-(run ? 6 : 11) * dt);
    f.vx += (ix * sp - f.vx) * k; f.vz += (iz * sp - f.vz) * k;
    const near = this.nearest(f, null, 2.7), v = Math.hypot(f.vx, f.vz); let want = null;
    if (near && !run) want = Math.atan2(near.x - f.x, near.z - f.z); else if (il > 0.15) want = Math.atan2(ix, iz);
    if (want !== null) f.yaw += clamp(angDiff(want, f.yaw), -(run ? 7 : 9) * dt, (run ? 7 : 9) * dt);
    f.x += f.vx * dt; f.z += f.vz * dt; this.bounds(f);
    if (v > 1.2 && f.fx.slip <= 0) for (const p of this.puddles) if (p.by !== f.i && Math.hypot(p.x - f.x, p.z - f.z) < p.r) { f.fx.slip = 3; this.hurt(this.f[p.by], f, 3); this.knock(f, Math.atan2(f.vx, f.vz) + Math.PI, -1.8, false); this.emit('slip', f.x, f.y, f.z); return; }
    if (!ok) return;
    if (f.in.block && !f.item) { this.set(f, 'block'); return; }
    for (const p of press) if (this.act(f, p, v)) break;
  }
  act(f, p, v) {
    const running = v > 3.1;
    if (p === 'a') {
      const down = this.nearest(f, (o) => LYING.has(o.st), 1.45), up = this.nearest(f, (o) => !LYING.has(o.st) && o.st !== 'fall', 1.6); let mv;
      if (f.item) mv = ITEMS[f.item.type].big ? 'wsmash' : 'wswing';
      else if (running) mv = f.c.speed >= 1 && this.rnd() < 0.55 ? 'dkick' : 'line';
      else if (down && (!up || this.dist(f, down) < this.dist(f, up))) mv = this.rnd() < 0.35 ? 'elbow' : 'stomp';
      else { mv = [['jab', 'hook', 'upper'], ['jab', 'hook', 'kick'], ['hook', 'kick', 'upper']][f.i % 3][f.combo % 3]; f.combo++; f.comboT = 1.0; }
      const t = down && ['stomp', 'elbow'].includes(mv) ? down : up || this.nearest(f, null, 2.4); if (t && (running ? this.facing(f, t, 60) : true)) this.look(f, t);
      f.sta = Math.max(0, f.sta - (mv === 'jab' ? 2 : 5)); this.set(f, 'strike', mv, STRIKES[mv].dur); this.emit('whoosh', f.x, f.y + 1.2, f.z, mv); return true;
    }
    if (p === 'g') {
      if (f.item) { this.set(f, 'throw', f.item.type, DUR.throw); return true; }
      const t = this.nearest(f, (o) => ['free', 'block', 'dizzy', 'hit', 'down', 'strike', 'greed', 'freeze'].includes(o.st) && o.inv <= 0 && o.p < 0, 1.5);
      if (t && this.facing(f, t, 75)) { this.grab(f, t); return true; }
      this.set(f, 'miss', '', DUR.miss); f.vx = Math.sin(f.yaw) * 2; f.vz = Math.cos(f.yaw) * 2; return true;
    }
    if (p === 's') { if (f.met < 100) { this.emit('deny', f.i); return false; } if (f.item) this.drop(f); f.met = 0; const t = this.nearest(f, null, 7); if (t) this.look(f, t); this.set(f, 'spc', f.char, SPECIALS[f.char].dur); this.emit('spc', f.i); return true; }
    if (p === 't') { this.set(f, 'taunt', '', DUR.taunt); f.vx = f.vz = 0; this.emit('taunt', f.i); return true; }
    if (p === 'u') return this.use(f);
    return false;
  }

  st_block(f, dt, press) {
    this.slide(f, dt, 8); const n = this.nearest(f, null, 3); if (n) f.yaw += clamp(angDiff(Math.atan2(n.x - f.x, n.z - f.z), f.yaw), -8 * dt, 8 * dt);
    if (!f.in.block || this.phase !== 'fight') this.set(f, 'free'); else if (press.includes('g')) { this.set(f, 'free'); this.act(f, 'g', 0); }
  }
  st_strike(f, dt) {
    const s = STRIKES[f.mv]; if (f.t < s.hit) { const c = Math.cos(f.yaw), n = Math.sin(f.yaw), t = this.nearest(f, (o) => !LYING.has(o.st), 1.0); const st = t && s.step < 3 ? 0 : s.step; f.vx = n * st; f.vz = c * st; }
    this.slide(f, dt, f.mv === 'dkick' ? 3 : 9);
    if (f.t >= s.hit && f.t < s.hit + 0.16) {
      for (const o of this.f) {
        if (!this.foe(f, o) || f.done['h' + o.i]) continue; const down = LYING.has(o.st); if (down !== (s.r === 'down')) continue;
        const w = f.item;
        if (this.dist(f, o) > s.range || !this.facing(f, o, s.r === 'down' ? 110 : 62)) continue;
        const dmg = w ? ITEMS[w.type].dmg * s.dmg : s.dmg;
        if (!this.strike(f, o, dmg, s.r, s.at)) continue; f.done['h' + o.i] = 1;
        if (w && this.once(f, 'w')) { this.emit('wep', o.x, o.y + 1.4, o.z, w.type); if (--w.uses <= 0) { w.x = o.x; w.y = o.y + 0.8; w.z = o.z; this.breakItem(w); } }
        if (!w && !down) break;
      }
      if (f.mv === 'elbow' && this.once(f, 'land')) this.emit('slam', f.x, f.y, f.z, 0.5);
    }
    if (f.mv === 'dkick' && f.t > 0.62 && this.once(f, 'land')) this.emit('slam', f.x, f.y, f.z, 0.45);
    if (f.t >= s.dur) this.set(f, 'free');
  }
  st_hit(f, dt) { const w = this.slide(f, dt, 6); if (f.t >= f.dur) { if (f.mv === 'freeze') f.inv = 0; this.set(f, 'free'); } return w; }
  st_miss(f, dt) { this.slide(f, dt, 6); if (f.t >= f.dur) this.set(f, 'free'); }
  st_greed(f, dt) { this.slide(f, dt, 8); if (f.t >= f.dur) this.set(f, 'free'); }
  st_makan(f, dt) { this.slide(f, dt, 8); if (f.t >= f.dur) { f.kny = KENYANG; this.emit('kenyang', f.i); this.set(f, 'free'); } } // menghabiskan ompreng, setelah itu perutnya berat
  st_rapat(f, dt) { f.vx = f.vz = 0; if (f.t >= f.dur) this.set(f, 'free'); } // duduk mencatat hasil rapat
  st_hadang(f, dt) { f.vx = f.vz = 0; if (f.t >= f.dur) this.set(f, 'free'); } // tertahan dua warga yang membawa bambu
  st_freeze(f, dt) { f.vx = f.vz = 0; if (f.t >= f.dur) this.set(f, 'free'); }
  st_mundur(f, dt) { // dipandu tukang parkir: jalan mundur sampai menabrak tali atau pagar
    f.x += f.vx * dt; f.z += f.vz * dt; f.md += Math.hypot(f.vx, f.vz) * dt; const w = this.bounds(f);
    if (w) { this.emit('brak', f.x, f.y + 1.1, f.z); const a = this.f[f.pk] || f; f.vx = f.vz = 0; this.set(f, 'hit', 'back', DUR.hit); this.strike(a, f, clamp(9 + f.md * 2.6, 9, 22), 'launch', 'head', 0.7); return; }
    if (f.t >= f.dur) { f.vx = f.vz = 0; this.set(f, 'dizzy', '', 0.6); }
  }
  st_taunt(f, dt, press) { f.met = Math.min(100, f.met + 9 * dt); if (f.t >= f.dur || (f.t > 0.4 && (press.length || Math.hypot(f.in.x, f.in.z) > 0.5))) this.set(f, 'free'); }
  st_dizzy(f, dt) { this.slide(f, dt, 4); if (f.t >= f.dur) this.set(f, 'free'); }
  st_pick(f) { if (f.t >= f.dur) this.set(f, 'free'); }
  st_throw(f, dt) {
    this.slide(f, dt, 8);
    if (f.t > 0.22 && f.item && this.once(f, 't')) { const it = f.item; f.item = null; it.by = -1; it.own = f.i; it.st = 'air'; it.x = f.x + Math.sin(f.yaw) * 0.5; it.z = f.z + Math.cos(f.yaw) * 0.5; it.y = f.y + 1.4; it.vx = Math.sin(f.yaw) * 8.5; it.vz = Math.cos(f.yaw) * 8.5; it.vy = 1.6; it.t = 0; this.emit('whoosh', it.x, it.y, it.z, 'throw'); }
    if (f.t >= f.dur) this.set(f, 'free');
  }
  st_fall(f, dt) {
    const sp = Math.hypot(f.vx, f.vz), wall = this.slide(f, dt, f.t > 0.45 ? 7 : 1.4);
    if (wall && sp > 3 && this.once(f, 'pagar')) this.emit('brak', f.x, 1.1, f.z); // badan menghantam pagar
    if (f.t > 0.4 && this.once(f, 'land')) this.emit('slam', f.x, f.y, f.z, 0.4);
    if (f.t >= f.dur) { this.lay(f); }
  }
  st_down(f, dt, press) { this.slide(f, dt, 9); f.dur -= press.length * 0.09; if (f.t >= f.dur && this.phase !== 'end') this.set(f, 'getup', f.face, DUR.getup); }
  st_getup(f) { if (f.t >= f.dur) { f.inv = 0.45; this.set(f, 'free'); } }
  st_kickout(f, dt) { this.slide(f, dt, 6); if (f.t >= f.dur) this.set(f, 'free'); }

  // ---------- cengkeraman
  grab(a, v) {
    if (v.st === 'block' && this.rnd() < 0.75) { this.emit('blocked', v.x, v.y + 1.2, v.z, 0); this.set(a, 'hit', 'gut', DUR.hit); return; }
    if (v.p >= 0) this.release(v); if (v.item) this.drop(v);
    const lift = LYING.has(v.st), behind = !lift && Math.abs(angDiff(a.yaw, v.yaw)) < 1.1; this.look(a, v); a.vx = a.vz = v.vx = v.vz = 0; a.p = v.i; v.p = a.i; a.lift = lift ? 0.45 : 0;
    if (behind) { this.pair(a, v, 'german'); return; }
    v.x = a.x + Math.sin(a.yaw) * LOCK_D; v.z = a.z + Math.cos(a.yaw) * LOCK_D; const ox = v.x, oz = v.z; this.bounds(v); a.x += v.x - ox; a.z += v.z - oz; v.yaw = a.yaw + Math.PI; if (lift) v.tp++;
    this.set(a, 'lock', 'a', 0); this.set(v, 'lock', 'v', 0); v.ctr = 1; this.emit('grab', v.x, v.y + 1.2, v.z);
  }
  st_lock(f, dt, press) {
    const o = this.f[f.p]; if (!o || o.st !== 'lock') { f.p = -1; this.set(f, 'free'); return; }
    if (f.mv === 'v') { if (press.includes('b') && f.ctr > 0 && f.t > 0.1) { f.ctr--; if (this.rnd() < (f.sta > o.sta ? 0.6 : 0.38)) { this.emit('reversal', f.i); f.met = Math.min(100, f.met + 10); this.set(f, 'lock', 'a'); this.set(o, 'lock', 'v'); o.ctr = 1; f.lift = 0; } } return; }
    if (f.t < (f.lift || 0.18)) { if (press.length) f.press.push(...press); return; }
    if (press.includes('a')) { f.knees = (f.knees || 0) + 1; f.t = 0.18; this.emit('whoosh', f.x, f.y + 1, f.z, 'knee'); this.emit('hit', o.x, o.y + 1.0, o.z, 'light', 'gut', Math.round(this.hurt(f, o, STRIKES.knee.dmg)), o.i, f.i); f.sq++; o.sq++; f.role = f.knees; if (f.knees >= 3) { f.knees = 0; this.release(f); this.set(f, 'free'); this.set(o, 'dizzy', '', 1.3); } return; }
    if (press.includes('g') || f.t > 2.2) {
      const [ix, iz, il] = this.input(f); f.knees = 0; let mv = f.c.moves[0];
      if (il > 0.4) { const d = angDiff(Math.atan2(ix, iz), f.yaw), ad = Math.abs(d); if (ad < 0.8) mv = f.c.moves[1]; else if (ad > 2.35) mv = f.c.moves[2]; else { this.whip(f, o, Math.atan2(ix, iz)); return; } }
      if (mv === 'german') { o.yaw = f.yaw; o.tp++; } this.pair(f, o, mv);
    }
  }
  whip(a, v, ang) { a.p = v.p = -1; a.yaw = ang; this.set(a, 'shove', '', DUR.shove); v.x = a.x + Math.sin(ang) * 0.6; v.z = a.z + Math.cos(ang) * 0.6; this.bounds(v); v.yaw = ang; v.n = 0; this.set(v, 'whip', '', 2.2); this.emit('whoosh', v.x, v.y + 1, v.z, 'throw'); }
  st_shove(f) { if (f.t >= f.dur) this.set(f, 'free'); }
  st_whip(f, dt) {
    f.vx = Math.sin(f.yaw) * 5; f.vz = Math.cos(f.yaw) * 5; f.x += f.vx * dt; f.z += f.vz * dt; const w = this.bounds(f);
    if (w) { this.emit('brak', f.x, 1.1, f.z); this.hurt(null, f, 8); this.knock(f, f.yaw + Math.PI, 1.5, false); return; }
    if (f.t > (f.n ? 0.75 : 2)) this.set(f, 'free');
  }

  pair(a, v, mv) {
    const P = PAIRS[mv], d = P.back ? 0.48 : LOCK_D, off = P.back ? 0 : Math.PI; a.p = v.i; v.p = a.i; let yaw = a.yaw;
    const end = (e, y) => [a.x + Math.cos(y) * e.x + Math.sin(y) * e.z, a.z - Math.sin(y) * e.x + Math.cos(y) * e.z];
    for (let k = 0; k < 24; k++) { const y = a.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.262, ends = [P.v, P.a, { x: 0, z: d }].filter(Boolean); if (ends.every((e) => this.valid(...end(e, y)))) { yaw = y; break; } }
    a.yaw = yaw; v.x = a.x + Math.sin(yaw) * d; v.z = a.z + Math.cos(yaw) * d; v.yaw = yaw + off; a.sta = Math.max(0, a.sta - 9); a.vx = a.vz = v.vx = v.vz = 0;
    this.set(a, 'mva', mv, P.dur); this.set(v, 'mvv', mv, P.dur); this.emit('lift', a.i, v.i, mv);
  }
  st_mva(a) {
    const P = PAIRS[a.mv], v = this.f[a.p]; if (!v) { this.set(a, 'free'); return; }
    const at = (e) => [a.x + Math.cos(a.yaw) * e.x + Math.sin(a.yaw) * e.z, a.z - Math.sin(a.yaw) * e.x + Math.cos(a.yaw) * e.z];
    if (a.t >= P.hit && this.once(a, 'i')) {
      const [x, z] = at(P.v), koBefore = v.hp <= 0.5, got = this.hurt(a, v, P.dmg * 1.1); this.emit('slam', x, a.y, z, 1); this.emit('hit', x, a.y + 0.3, z, 'slam', 'body', Math.round(got), v.i, a.i); if (koBefore && this.mortal(v)) v.ko = a.i;
    }
    if (a.t >= P.dur) {
      const [vx, vz] = at(P.v), yaw = a.yaw; v.face = P.v.face; this.tele(v, vx, vz, yaw + P.v.yaw * D2R); a.p = v.p = -1; this.bounds(v); this.lay(v, 0.5);
      if (P.a) { const [ax, az] = at(P.a); a.face = P.a.face; this.tele(a, ax, az, yaw + P.a.yaw * D2R); this.bounds(a); this.set(a, 'down', '', 0.35); } else this.set(a, 'free');
      if (v.ko !== undefined) { const k = v.ko; delete v.ko; this.ko(v, this.f[k]); }
    }
  }
  st_mvv(f) { const o = this.f[f.p]; if (!o || (o.st !== 'mva' && f.t > 0.1)) { f.p = -1; this.set(f, 'free'); } }

  // ---------- pin
  pin(a, v) {
    a.p = v.i; v.p = a.i; const s = Math.cos(v.yaw) * (a.x - v.x) - Math.sin(v.yaw) * (a.z - v.z) > 0 ? 1 : -1, sd = v.face === 'd';
    if (sd) { v.yaw += Math.PI; v.face = 'u'; v.tp++; } const side = sd ? -s : s; // dibalik dulu supaya telentang
    a.x = v.x + Math.cos(v.yaw) * side * 0.42 - Math.sin(v.yaw) * 0.22; a.z = v.z - Math.sin(v.yaw) * side * 0.42 - Math.cos(v.yaw) * 0.22; a.yaw = v.yaw - (side * Math.PI) / 2; { const ox = a.x, oz = a.z; this.bounds(a); v.x += a.x - ox; v.z += a.z - oz; } // dekat pagar: geser keduanya ke dalam
    a.vx = a.vz = 0;
    v.kick = 0; v.need = 3 + (1 - v.hp / v.max) ** 1.4 * 17; v.cnt = 0; this.set(a, 'pin'); this.set(v, 'pinned'); this.emit('pin', a.i, v.i);
  }
  st_pin(a, dt, press) {
    const v = this.f[a.p]; if (!v || v.st !== 'pinned') { a.p = -1; this.set(a, 'free'); return; }
    if (a.t > 0.6 && press.includes('u')) { this.release(a); this.set(a, 'free'); return; }
    const n = Math.floor((a.t - 0.25) / 0.85); if (n > v.cnt && n <= 3) { v.cnt = n; this.emit('count', n, v.x, v.y, v.z, v.i); if (n === 3) this.pinned(a, v); }
  }
  st_pinned(v, dt, press) {
    v.kick += press.length; const a = this.f[v.p]; if (!a || a.st !== 'pin') { v.p = -1; this.lay(v, -0.6); return; }
    if (v.kick >= v.need && v.t > 0.5) { this.emit('kickout', v.i, v.cnt); v.p = a.p = -1; v.inv = 0.8; v.met = Math.min(100, v.met + 12); this.set(v, 'getup', 'u', DUR.getup); a.vx = -Math.sin(a.yaw) * 2; a.vz = -Math.cos(a.yaw) * 2; this.set(a, 'kickout', '', DUR.kickout); }
  }

  // ---------- jurus spesial
  area(f, r, deg, fn) { for (const o of this.f) if (this.foe(f, o) && !SAFE.has(o.st) && this.dist(f, o) < r && this.facing(f, o, deg)) fn(o); }
  st_spc(f, dt) {
    const x0 = f.x, z0 = f.z, t = f.t, go = (v) => { f.vx = Math.sin(f.yaw) * v; f.vz = Math.cos(f.yaw) * v; f.x += f.vx * dt; f.z += f.vz * dt; return this.bounds(f); };
    const aim = (r) => { const o = this.nearest(f, (q) => !LYING.has(q.st), 7) || this.nearest(f, null, 7); if (o) f.yaw += clamp(angDiff(Math.atan2(o.x - f.x, o.z - f.z), f.yaw), -r * dt, r * dt); return o; };
    const ram = (r, dmg, p, all) => { let n = 0; this.area(f, r, 85, (o) => { if (f.done['o' + o.i]) return; f.done['o' + o.i] = 1; if (this.strike(f, o, dmg, LYING.has(o.st) ? 'down' : 'launch', 'gut', p)) n++; }); return n && !all; };
    switch (f.mv) {
      case 'polisi':
        if (t > 0.45 && this.once(f, 'w')) { this.emit('whistle', f.i); this.area(f, 5.5, 181, (o) => { if (!LYING.has(o.st) && o.st !== 'fall') { if (o.p >= 0) this.release(o); this.set(o, 'freeze', '', DUR.freeze); } }); }
        if (t > 0.45 && t < 1.0) aim(9); if (t > 1.0 && t < 1.75 && !f.done.hit) { go(6.4); if (ram(1.05, 22, 1.2)) { f.done.hit = 1; this.emit('belly', f.x, f.y + 1, f.z); } } break;
      case 'tentara': if (t < 0.45) aim(9); else if (t < 1.35 && !f.done.hit) { const w = go(7.6); if (ram(1.0, 25, 1.15)) f.done.hit = 1; if (w) f.done.hit = 1; } else this.slide(f, dt, 5); break;
      case 'dokter': if (t < 0.5) { const o = aim(9); if (o && this.dist(f, o) > 0.95) go(4.2); } if (t > 0.6 && this.once(f, 'j')) { let n = 0; this.area(f, 1.5, 70, (o) => { if (n++) return; this.strike(f, o, 10, 'light', 'gut'); o.fx.conf = 6; o.fx.pois = 6; this.emit('inject', o.i); if (o.st === 'hit' || o.st === 'free') this.set(o, 'dizzy', '', 1.9); }); } break;
      case 'koruptor': if (t < 0.45) aim(9); if (t > 0.5 && this.once(f, 'm')) { f.hp = Math.min(f.max, f.hp + 18); this.emit('money', f.i); this.area(f, 3.6, 80, (o) => { this.hurt(f, o, 5); if (LYING.has(o.st) || o.st === 'fall') return; if (o.p >= 0) this.release(o); if (o.item) this.drop(o); this.set(o, 'greed', '', DUR.greed); }); } break;
      case 'bakso': aim(6); for (const [k, at] of [0.4, 0.75, 1.1].entries()) if (t > at && this.once(f, 'b' + k)) { const o = this.nearest(f, null, 9); this.balls.push({ id: this.nid++, by: f.i, to: o ? o.i : -1, x: f.x + Math.sin(f.yaw) * 0.6, y: f.y + 1.3, z: f.z + Math.cos(f.yaw) * 0.6, yaw: f.yaw, t: 0, last: k === 2 }); this.emit('whoosh', f.x, f.y + 1.3, f.z, 'ball'); } break;
      case 'nasgor': if (t > 0.3 && t < 1.35) { if (this.once(f, 'f')) this.emit('fire', f.i); const o = aim(3); if (o && this.dist(f, o) > 0.8) go(1.7); this.area(f, 1.75, 181, (q) => { if (f.done['o' + q.i]) return; f.done['o' + q.i] = 1; if (this.strike(f, q, 17, LYING.has(q.st) ? 'down' : 'launch', 'side', 1)) q.fx.burn = 4; }); } break;
      case 'ketoprak': if (t < 0.35) { const o = aim(10); f.lp = o ? clamp(this.dist(f, o) - 0.75, 0, 3.2) : 1.8; } else if (t < 0.95) { go(f.lp / 0.6); f.y = Math.sin(Math.PI * clamp((t - 0.35) / 0.6, 0, 1)) * 1.15; } else { f.y = 0; if (this.once(f, 'q')) { const x = f.x + Math.sin(f.yaw) * 0.7, z = f.z + Math.cos(f.yaw) * 0.7, R = 2.1; this.emit('quake', x, f.y, z, 0); for (const o of this.f) { const d = Math.hypot(o.x - x, o.z - z); if (this.foe(f, o) && d < R) this.strike(f, o, 24 - d * 5, LYING.has(o.st) ? 'down' : 'launch', 'head', 1); } } } break;
      case 'gorengan': if (t < 0.45) aim(9); if (t > 0.5 && this.once(f, 'o')) { const x = f.x + Math.sin(f.yaw) * 1.5, z = f.z + Math.cos(f.yaw) * 1.5; this.puddles.push({ id: this.nid++, x: clamp(x, -LX, LX), z: clamp(z, -LZ, LZ), r: 1.15, t: 10, by: f.i }); this.emit('oil', f.i); this.area(f, 2.9, 52, (o) => { if (this.strike(f, o, 12, LYING.has(o.st) ? 'down' : 'heavy', 'head')) o.fx.burn = 4.5; }); } break;
      case 'sultan': case 'lori':
      case 'gojek': { const car = f.mv !== 'gojek', lori = f.mv === 'lori'; if (t < 0.5) aim(9); else if (t < 2.15) { if (this.once(f, 'v')) this.emit('motor', f.i, lori ? 2 : car ? 1 : 0); const [ix, iz, il] = this.input(f); if (il > 0.3 && !f.bot) f.yaw += clamp(angDiff(Math.atan2(ix, iz), f.yaw), -3.2 * dt, 3.2 * dt); else aim(2.4); const w = go(lori ? 7.2 : car ? 7.8 : 6.8); if (w) { f.yaw = Math.atan2(-f.x, -f.z) + (this.rnd() - 0.5) * 0.6; for (const k in f.done) if (k[0] === 'o') delete f.done[k]; } ram(lori ? 1.5 : car ? 1.4 : 1.15, lori ? 20 : car ? 19 : 17, car ? 1.2 : 1.1, true); } else this.slide(f, dt, 5); break; }
      case 'preman': // sergap, tampar bertubi-tubi, tamparan terakhir merampas isi bar jurus lawan
        if (t < 0.45) { const o = aim(10); if (o && this.dist(f, o) > 0.95) go(6.2); }
        else if (t < 1.35) { aim(5); const k = Math.floor((t - 0.5) / 0.17); if (t > 0.5 && this.once(f, 's' + k)) this.area(f, 1.45, 70, (o) => { this.strike(f, o, 2.6, LYING.has(o.st) ? 'down' : 'light', k % 2 ? 'side' : 'head'); this.emit('slap', o.x, o.y + 1.45, o.z); if (o.st === 'hit') { o.dur = 0.5; o.vx *= 0.2; o.vz *= 0.2; } o.stun = 0; }); }
        else if (t > 1.5 && this.once(f, 'u')) this.area(f, 1.6, 75, (o) => { const m = Math.min(o.met, 60); if (this.strike(f, o, 12, LYING.has(o.st) ? 'down' : 'launch', 'head', 1.1)) { o.met -= m; f.met = Math.min(100, f.met + m); this.emit('palak', o.i, f.i, Math.round(m)); } });
        break;
      case 'parkir': // "terus... terus..." lawan di depan berjalan mundur sampai menabrak tali/pagar
        if (t < 0.4) aim(9); if (t > 0.3 && this.once(f, 'w')) this.emit('priit', f.i);
        if (t > 0.55 && this.once(f, 'm')) this.area(f, 6, 100, (o) => { if (LYING.has(o.st) || o.st === 'fall') return; if (o.p >= 0) this.release(o); if (o.item) this.drop(o); const d = this.dist(f, o) || 0.01, s = 4.2; this.set(o, 'mundur', '', 1.7); o.vx = ((o.x - f.x) / d) * s; o.vz = ((o.z - f.z) / d) * s; o.yaw = Math.atan2(f.x - o.x, f.z - o.z); o.pk = f.i; o.md = 0; });
        break;
      case 'kost': // lempar cucian bau, lalu makan mi instan
        if (t < 0.45) aim(9);
        if (t > 0.55 && this.once(f, 'c')) { this.emit('cucian', f.i); this.area(f, 3.3, 55, (o) => { if (this.strike(f, o, 7, LYING.has(o.st) ? 'down' : 'heavy', 'head')) { o.fx.conf = Math.max(o.fx.conf, 5); if (o.st === 'hit' || o.st === 'free') this.set(o, 'dizzy', '', 1.6); } }); }
        if (t > 1.25 && this.once(f, 'mi')) { f.hp = Math.min(f.max, f.hp + 14); this.emit('mie', f.i); }
        break;
      case 'petani': // cangkul menghantam tanah, gelombang lumpur menjalar lurus ke depan
        if (t < 0.55) { aim(9); f.wx = f.x; f.wz = f.z; f.wy = f.yaw; }
        else if (t > 0.8 && t < 1.55) {
          const d = 0.6 + (t - 0.8) * 8.5, sx = Math.sin(f.wy), cz = Math.cos(f.wy); if (this.once(f, 'q')) this.emit('cangkul', f.x + sx * 0.8, f.y, f.z + cz * 0.8);
          const k = Math.floor(t * 12); if (this.once(f, 'l' + k)) this.emit('lumpur', f.wx + sx * d, f.y, f.wz + cz * d);
          for (const o of this.f) { if (!this.foe(f, o) || f.done['o' + o.i]) continue; const dx = o.x - f.wx, dz = o.z - f.wz, al = dx * sx + dz * cz; if (al < d - 0.7 || al > d + 0.35 || Math.abs(dx * cz - dz * sx) > 0.95) continue; f.done['o' + o.i] = 1; this.strike(f, o, 16, LYING.has(o.st) ? 'down' : 'launch', 'gut', 1.1); }
        }
        break;
      case 'koki': { // panci raksasa jatuh menutup kepala lawan terdekat, lalu digetok sendok sayur
        const o = this.f[f.done.o - 1]; if (t < 0.5) aim(9);
        if (t > 0.42 && this.once(f, 'p')) { const q = this.nearest(f, (x) => !SAFE.has(x.st) && !LYING.has(x.st) && this.facing(f, x, 110), 6); f.done.o = q ? q.i + 1 : 0; this.emit('panci', f.i, q ? q.i : -1); }
        if (o && t > 0.85 && this.once(f, 'j')) { if (this.foe(f, o) && !SAFE.has(o.st)) { if (o.p >= 0) this.release(o); if (o.item) this.drop(o); this.hurt(f, o, 13); this.emit('pancijatuh', o.i, f.i); if (!LYING.has(o.st) && o.st !== 'fall') { o.fx.conf = Math.max(o.fx.conf, 3.6); this.set(o, 'dizzy', '', 2.6); } for (const q of this.f) if (q !== o && this.foe(f, q) && this.dist(o, q) < 1.3) this.strike(f, q, 7, LYING.has(q.st) ? 'down' : 'heavy', 'side'); } else f.done.o = 0; }
        if (o && t > 0.9 && t < 1.35) { f.yaw += clamp(angDiff(Math.atan2(o.x - f.x, o.z - f.z), f.yaw), -10 * dt, 10 * dt); if (this.dist(f, o) > 1.0) go(6.6); }
        if (o && t > 1.4 && this.once(f, 'g') && this.foe(f, o) && this.dist(f, o) < 1.7) { this.hurt(f, o, 12); this.emit('getok', o.i, f.i); if (o.st === 'dizzy') { o.t = 0; o.dur = 1.9; } }
        break;
      }
      case 'menteri': { // enam bundel berkas berjatuhan bergantian ke arah lawan, ditutup satu lemari arsip; bayangannya tampak setengah detik sebelumnya
        const B = (f.done.b ??= []); if (t < 0.45) aim(9);
        for (let k = 0; k < 7; k++) if (t > 0.5 + k * 0.16 + (k > 5 ? 0.14 : 0) && this.once(f, 'b' + k)) {
          const L = this.f.filter((q) => this.foe(f, q) && !SAFE.has(q.st) && this.dist(f, q) < 7).sort((p, q) => this.dist(f, p) - this.dist(f, q)), besar = k > 5, q = besar ? L[0] : L[k % L.length], a = this.rnd() * 6.28, j = besar ? 0.15 : 0.45;
          let x = clamp(q ? q.x + q.vx * 0.3 + Math.sin(a) * j : f.x + Math.sin(f.yaw) * 2.4 + Math.sin(a) * 1.6, -LX, LX), z = clamp(q ? q.z + q.vz * 0.3 + Math.cos(a) * j : f.z + Math.cos(f.yaw) * 2.4 + Math.cos(a) * 1.6, -LZ, LZ); const jr = Math.hypot(x - f.x, z - f.z), mn = besar ? 1.05 : 0.75; if (jr < mn) { const w = jr > 0.05 ? Math.atan2(x - f.x, z - f.z) : f.yaw; x = clamp(f.x + Math.sin(w) * mn, -LX, LX); z = clamp(f.z + Math.cos(w) * mn, -LZ, LZ); } B.push({ t: t + 0.5, x, z, besar }); this.emit('berkas', f.i, x, z, besar ? 1 : 0);
        }
        for (const h of B) if (!h.ok && t > h.t) { h.ok = 1; for (const q of this.f) { const d = Math.hypot(q.x - h.x, q.z - h.z); if (this.foe(f, q) && !SAFE.has(q.st) && d < (h.besar ? 1.2 : 0.8)) this.strike(f, q, h.besar ? 15 : 6, LYING.has(q.st) ? 'down' : h.besar ? 'launch' : 'heavy', 'head', 0.8); } }
        break;
      }
      case 'presiden': { // empat pengawal berlari bergantian menyerbu lawan terdekat lalu membantingnya; Tangkis masih bisa menahannya
        const B = (f.done.b ??= []); if (t < 0.4) aim(9);
        for (let k = 0; k < 4; k++) if (t > 0.4 + k * 0.2 && this.once(f, 'b' + k)) { const L = this.f.filter((q) => this.foe(f, q) && !SAFE.has(q.st) && this.dist(f, q) < 9).sort((p, q) => this.dist(f, p) - this.dist(f, q)), q = L[k % (L.length || 1)]; B.push({ t: t + 0.62, i: q ? q.i : -1 }); this.emit('kawal', f.i, q ? q.i : -1, k); }
        for (const h of B) if (!h.ok && t > h.t) { h.ok = 1; const q = this.f[h.i]; if (q && this.foe(f, q) && !SAFE.has(q.st)) { if (q.p >= 0) this.release(q); const rebah = LYING.has(q.st); this.strike(f, q, rebah ? 7 : 12, rebah ? 'down' : 'launch', 'gut', 0.85); } }
        break;
      }
      case 'kades': { // stempel raksasa membayangi lawan terdekat, lalu jatuh di tempat ia berada sesaat sebelumnya: yang lincah masih bisa menghindar
        const o = this.f[f.done.o - 1]; if (t < 0.5) aim(9);
        if (t > 0.4 && this.once(f, 'p')) { const q = this.nearest(f, (x) => !SAFE.has(x.st) && !LYING.has(x.st) && this.facing(f, x, 110), 6.5); f.done.o = q ? q.i + 1 : 0; f.wx = q ? q.x : f.x + Math.sin(f.yaw) * 2; f.wz = q ? q.z : f.z + Math.cos(f.yaw) * 2; this.emit('stempel', f.i, q ? q.i : -1, f.wx, f.wz); }
        if (o && t > 0.4 && t < 0.86 && !SAFE.has(o.st)) { f.wx = o.x; f.wz = o.z; }
        if (t > 0.94 && this.once(f, 'j')) this.emit('sah', f.i, f.wx, f.wz);
        if (t > 1.04 && this.once(f, 'g')) for (const q of this.f) { const d = Math.hypot(q.x - f.wx, q.z - f.wz); if (!this.foe(f, q) || d > 1.5 || SAFE.has(q.st)) continue; if (q.st === 'block') this.set(q, 'free'); if (this.strike(f, q, d < 0.9 ? 24 : 13, LYING.has(q.st) ? 'down' : 'launch', 'head', 0.9) && d < 0.9) q.vx = q.vz = 0; }
        break;
      }
      case 'pegawai': { if (t < 0.45) { const o = aim(10); if (o && this.dist(f, o) > 0.95) go(6); } else if (t < 1.8) { aim(5); const k = Math.floor((t - 0.45) / 0.13); if (this.once(f, 'p' + k)) this.area(f, 1.4, 70, (o) => { this.strike(f, o, 2.1, LYING.has(o.st) ? 'down' : 'light', k % 2 ? 'head' : 'gut'); if (o.st === 'hit') { o.dur = 0.5; o.vx *= 0.3; o.vz *= 0.3; } o.stun = 0; }); } else if (t > 1.95 && this.once(f, 'u')) this.area(f, 1.6, 75, (o) => this.strike(f, o, 11, LYING.has(o.st) ? 'down' : 'launch', 'chin', 1.15)); break; }
    }
    if (f.x === x0 && f.z === z0) f.vx = f.vz = 0; // diam di tempat: jangan laporkan sisa kecepatan, nanti badannya digambar bergetar
    if (f.t >= f.dur) { f.y = 0; this.set(f, 'free'); }
  }

  // ---------- fisika sederhana
  separate() {
    const solid = (f) => SOLID.has(f.st);
    for (let i = 0; i < this.f.length; i++) for (let j = i + 1; j < this.f.length; j++) {
      const a = this.f[i], b = this.f[j]; if (!solid(a) || !solid(b)) continue; const d = this.dist(a, b) || 0.01, m = RADIUS * 2 - d; if (m <= 0) continue;
      const nx = (b.x - a.x) / d, nz = (b.z - a.z) / d; a.x -= nx * m * 0.5; a.z -= nz * m * 0.5; b.x += nx * m * 0.5; b.z += nz * m * 0.5; this.bounds(a); this.bounds(b);
    }
  }
  tickBalls(dt) {
    for (const b of this.balls) {
      b.t += dt; const o = this.f[b.to]; if (o && o.alive && b.t < 0.8) b.yaw += clamp(angDiff(Math.atan2(o.x - b.x, o.z - b.z), b.yaw), -3 * dt, 3 * dt);
      b.x += Math.sin(b.yaw) * 7.5 * dt; b.z += Math.cos(b.yaw) * 7.5 * dt; const base = o && LYING.has(o.st) ? 0.4 : 1.15, ty = base; b.y += (ty - b.y) * 4 * dt;
      for (const q of this.f) if (this.foe(this.f[b.by], q) && Math.hypot(q.x - b.x, q.z - b.z) < 0.62 && Math.abs(q.y + 0.9 - b.y) < 1.3 && this.strike(this.f[b.by], q, 10, LYING.has(q.st) ? 'down' : b.last ? 'launch' : 'heavy', 'gut')) { b.t = 99; this.emit('splat', b.x, b.y, b.z); break; }
      if (b.t < 90 && (b.t > 2 || this.outside(b.x, b.z))) { b.t = 99; this.emit('splat', b.x, b.y, b.z); }
    }
    this.balls = this.balls.filter((b) => b.t < 90);
  }

}
