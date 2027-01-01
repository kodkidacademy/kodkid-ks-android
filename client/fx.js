// Efek partikel ringan: debu, percikan, api, uang, minyak, serpihan, konfeti.
import { ParticleSystem, DynamicTexture, Vector3, Color4, MeshBuilder, PBRMaterial, Color3, StandardMaterial, Quaternion } from './bjs.js';

export class Fx {
  constructor(scene, low) {
    this.s = scene; this.k = low ? 0.5 : 1; const tex = (n, f) => { const t = new DynamicTexture(n, 64, scene, false), g = t.getContext(); g.clearRect(0, 0, 64, 64); f(g); t.hasAlpha = true; t.update(); return t; };
    const soft = tex('p1', (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const note = tex('p2', (g) => { g.fillStyle = '#d4514a'; g.fillRect(4, 18, 56, 28); g.fillStyle = '#f6e3d6'; g.fillRect(8, 22, 48, 20); g.fillStyle = '#b5352f'; g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.fillText('100', 32, 38); });
    const sq = tex('p3', (g) => { g.fillStyle = '#fff'; g.fillRect(8, 20, 48, 24); });
    const mk = (n, t, cap, o) => { const p = new ParticleSystem(n, cap, scene); p.particleTexture = t; p.emitter = new Vector3(); p.minEmitBox = new Vector3(-0.05, -0.05, -0.05); p.maxEmitBox = new Vector3(0.05, 0.05, 0.05); p.emitRate = 0; p.manualEmitCount = 0; p.updateSpeed = 1 / 60; p.blendMode = o.add ? ParticleSystem.BLENDMODE_ONEONE : ParticleSystem.BLENDMODE_STANDARD; [p.minSize, p.maxSize] = o.size; [p.minLifeTime, p.maxLifeTime] = o.life; [p.minEmitPower, p.maxEmitPower] = o.pow; p.gravity = new Vector3(0, o.g ?? 0, 0); p.direction1 = new Vector3(-1, o.up?.[0] ?? -0.4, -1); p.direction2 = new Vector3(1, o.up?.[1] ?? 1, 1); p.color1 = new Color4(...o.c1); p.color2 = new Color4(...o.c2); p.colorDead = new Color4(...o.c3); if (o.spin) { p.minAngularSpeed = -o.spin; p.maxAngularSpeed = o.spin; p.maxInitialRotation = 6; } if (o.grow) { p.addSizeGradient(0, o.size[0], o.size[1]); p.addSizeGradient(1, o.size[0] * o.grow, o.size[1] * o.grow); } p.start(); return p; };
    this.p = {
      dust: mk('dust', soft, 90, { size: [0.2, 0.45], life: [0.35, 0.8], pow: [0.6, 2], up: [0.05, 0.5], c1: [0.8, 0.78, 0.74, 0.28], c2: [0.7, 0.68, 0.64, 0.2], c3: [0.6, 0.6, 0.6, 0], grow: 2.2 }),
      spark: mk('spark', soft, 70, { add: 1, size: [0.05, 0.14], life: [0.1, 0.28], pow: [2, 5], c1: [1, 0.95, 0.7, 1], c2: [1, 0.7, 0.3, 1], c3: [0.4, 0.1, 0, 0], g: -4 }),
      sweat: mk('sweat', soft, 60, { size: [0.02, 0.05], life: [0.25, 0.5], pow: [1.5, 3.5], c1: [0.85, 0.92, 1, 0.8], c2: [0.7, 0.8, 0.9, 0.7], c3: [0.7, 0.8, 0.9, 0], g: -8, up: [0, 1.4] }),
      fire: mk('fire', soft, 220, { add: 1, size: [0.12, 0.34], life: [0.18, 0.45], pow: [0.4, 1.2], c1: [1, 0.6, 0.15, 0.9], c2: [1, 0.3, 0.05, 0.8], c3: [0.2, 0.02, 0, 0], g: 3.5, up: [0.4, 1.6] }),
      wajan: mk('wajan', soft, 90, { add: 1, size: [0.09, 0.2], life: [0.16, 0.36], pow: [0.35, 0.8], c1: [1, 0.6, 0.15, 0.8], c2: [1, 0.32, 0.05, 0.7], c3: [0.2, 0.02, 0, 0], g: 1.5, up: [1, 1.8] }),
      money: mk('money', note, 120, { size: [0.14, 0.2], life: [1.3, 2.6], pow: [1, 3.6], c1: [1, 1, 1, 1], c2: [1, 0.92, 0.9, 1], c3: [1, 1, 1, 0], g: -2.4, up: [0.5, 2], spin: 5 }),
      chip: mk('chip', sq, 80, { size: [0.05, 0.16], life: [0.5, 1], pow: [2, 5], c1: [0.62, 0.42, 0.22, 1], c2: [0.45, 0.3, 0.15, 1], c3: [0.4, 0.25, 0.1, 0], g: -9, up: [0.2, 2], spin: 9 }),
      oil: mk('oil', soft, 120, { size: [0.05, 0.16], life: [0.35, 0.7], pow: [2, 4.5], c1: [0.95, 0.68, 0.12, 0.95], c2: [0.85, 0.5, 0.06, 0.9], c3: [0.7, 0.4, 0.05, 0], g: -8, up: [0.2, 1.2] }),
      brown: mk('brown', soft, 60, { size: [0.06, 0.2], life: [0.25, 0.6], pow: [1.5, 4], c1: [0.42, 0.26, 0.15, 0.95], c2: [0.6, 0.35, 0.16, 0.9], c3: [0.4, 0.2, 0.1, 0], g: -7, up: [0.1, 1.5] }),
      green: mk('green', soft, 60, { add: 1, size: [0.05, 0.16], life: [0.4, 0.9], pow: [0.3, 1.1], c1: [0.3, 1, 0.35, 0.8], c2: [0.2, 0.8, 0.5, 0.6], c3: [0, 0.2, 0.05, 0], g: 1.2, up: [0.3, 1] }),
      kain: mk('kain', sq, 90, { size: [0.12, 0.26], life: [0.6, 1.2], pow: [1.5, 4], c1: [0.85, 0.3, 0.28, 1], c2: [0.3, 0.45, 0.85, 1], c3: [0.85, 0.85, 0.5, 0], g: -6, up: [0.2, 1.2], spin: 7 }),
      jejak: mk('jejak', soft, 160, { add: 1, size: [0.16, 0.26], life: [0.12, 0.26], pow: [0, 0.15], c1: [1, 1, 0.9, 0.5], c2: [0.7, 0.85, 1, 0.4], c3: [0.3, 0.5, 1, 0] }),
      kertas: mk('kertas', sq, 200, { size: [0.16, 0.3], life: [0.9, 2.2], pow: [1.2, 4.2], c1: [1, 1, 0.97, 1], c2: [0.93, 0.92, 0.86, 1], c3: [1, 1, 1, 0], g: -2.6, up: [0.5, 2.2], spin: 6 }),
      conf: mk('conf', sq, 260, { size: [0.05, 0.12], life: [2, 3.6], pow: [1, 5], c1: [1, 0.85, 0.2, 1], c2: [0.9, 0.2, 0.2, 1], c3: [0.2, 0.6, 1, 0], g: -2, up: [0.2, 2], spin: 8 }),
    };
    const w = this.p.wajan; w.direction1.set(-0.25, 1, -0.25); w.direction2.set(0.25, 1.8, 0.25); w.minEmitBox.set(-0.07, 0, -0.07); w.maxEmitBox.set(0.07, 0.02, 0.07);
    this.balls = new Map(); this.pud = new Map(); this.rings = []; this.layang = []; this.pan = []; this.rombongan = []; this.duduk = []; this.jatuh = []; this.cecer = []; this.gelaran = []; this.pasukan = [];
    this.pm = new PBRMaterial('minyak', scene); this.pm.albedoColor = new Color3(0.5, 0.26, 0.02); this.pm.roughness = 0.08; this.pm.metallic = 0.1; this.pm.alpha = 0.72; this.pm.zOffset = -2;
    this.rm = new StandardMaterial('gel', scene); this.rm.disableLighting = true; this.rm.emissiveColor = new Color3(1, 0.85, 0.5); this.rm.alphaMode = 1;
  }
  emit(k, x, y, z, n) { const p = this.p[k]; p.emitter.set(x, y, z); p.manualEmitCount = Math.max(1, Math.round(n * this.k)) + Math.max(0, p.manualEmitCount); }
  // api di dalam wajan: ikut terbawa saat wajannya digerakkan, tidak tertinggal di belakang
  apiWajan(p, f) { const l = f.apiLalu, d = l && [0, 1, 2].map((i) => p[i] - l[i]); if (d && Math.hypot(...d) < 0.5) for (const q of this.p.wajan.particles) if (Math.hypot(q.position.x - l[0], q.position.z - l[2]) < 0.45) q.position.addInPlaceFromFloats(d[0] * 0.9, d[1] * 0.9, d[2] * 0.9); f.apiLalu = p; this.emit('wajan', p[0], p[1], p[2], 3); }
  ring(x, y, z, size) { const m = MeshBuilder.CreateTorus('gel', { diameter: 1, thickness: 0.07, tessellation: 28 }, this.s), mt = this.rm.clone('g'); m.material = mt; m.position.set(x, y + 0.05, z); m.scaling.setAll(0.2); this.rings.push({ m, mt, t: 0, size }); }
  sync(list, pud, props) {
    const seen = new Set(); for (const [id, x, y, z, kind = 'bola', yaw = 0] of list) { seen.add(id); let b = this.balls.get(id); if (!b) { b = { m: props.make(kind), kind, x, y, z, yaw }; b.m.position.set(x, y, z); this.balls.set(id, b); } b.x = x; b.y = y; b.z = z; b.yaw = yaw; } for (const [id, b] of this.balls) if (!seen.has(id)) { b.m.dispose(); this.balls.delete(id); }
    const sp = new Set(); for (const [id, x, zone, z, r, t] of pud) { sp.add(id); let m = this.pud.get(id); if (!m) { m = MeshBuilder.CreateDisc('minyak', { radius: r, tessellation: 26 }, this.s); m.rotation.x = Math.PI / 2; m.position.set(x, 0.012, z); m.material = this.pm; m.scaling.setAll(0.2); this.pud.set(id, m); } const k = Math.min(1, t * 0.8); m.scaling.x += (k * 1.1 - m.scaling.x) * 0.2; m.scaling.y += (k * 0.92 - m.scaling.y) * 0.2; } for (const [id, m] of this.pud) if (!sp.has(id)) { m.dispose(); this.pud.delete(id); }
  }
  update(dt) {
    this.gerakBarang(dt);
    for (const b of this.balls.values()) {
      const p = b.m.position, k = 1 - Math.exp(-18 * dt), q = b.m.rotationQuaternion; p.x += (b.x - p.x) * k; p.y += (b.y - p.y) * k; p.z += (b.z - p.z) * k; b.a = (b.a || 0) + dt * 9;
      if (b.kind === 'bola') { q.set(Math.sin(b.a / 2), 0, 0, Math.cos(b.a / 2)); if (Math.random() < 0.6) this.emit('fire', p.x, p.y, p.z, 3); }
      else { q.set(0, Math.sin(b.a / 4), 0, Math.cos(b.a / 4)); }
    }
    this.rings = this.rings.filter((r) => { r.t += dt; const u = r.t / 0.45; r.m.scaling.set(0.2 + u * r.size, 1, 0.2 + u * r.size); r.mt.alpha = Math.max(0, 0.7 * (1 - u)); if (u >= 1) { r.mt.dispose(); r.m.dispose(); return false; } return true; });
  }
  // barang melayang dari a ke b (fungsi letak), berputar seperti piring terbang
  terbang(m, a, b, dur, puncak = 0.5) { this.layang.push({ m, a: a(), b, t: 0, dur, puncak }); }
  // panci raksasa: jatuh dari atas, menutup kepala f selama dia sempoyongan, lalu terlempar
  panci(m, f) { for (const q of this.pan) if (q.f === f) q.lepas = 1; this.pan.push({ m, f, t: 0, y: 2.6, v: 0 }); m.setEnabled(false); }
  // kursi rapat muncul tepat di bawah f dan menghilang begitu ia berdiri lagi
  rapat(m, f) { m.position.set(f.x, 0, f.z); m.scaling.setAll(0.01); this.duduk.push({ m, f, t: 0, k: 0 }); }
  // bundel berkas (atau lemari arsip) jatuh ke (x, z) dalam setengah detik; kertasnya berceceran sebentar
  berkas(buat, x, z, besar) {
    if (!this.bb) { const t = this.bb = new StandardMaterial('bayangberkas', this.s); t.disableLighting = true; t.emissiveColor = new Color3(0.02, 0.03, 0.08); t.alpha = 0.42; t.zOffset = -2; }
    const b = MeshBuilder.CreateDisc('bayangberkas', { radius: besar ? 0.75 : 0.5, tessellation: 24 }, this.s), m = buat(besar ? 'lemari' : 'berkas'), a = Math.random() * 6.28; b.rotation.x = Math.PI / 2; b.material = this.bb; b.isPickable = false; b.position.set(x, 0.013, z); b.scaling.setAll(0.2); m.position.set(x, 7, z); this.jatuh.push({ m, b, buat, x, z, a: besar ? (Math.random() - 0.5) * 0.6 : a, t: 0, besar });
  }
  kantor(dt) {
    this.duduk = this.duduk.filter((q) => { q.t += dt; const { m, f } = q; if (!f.visible || q.t > 4) { m.dispose(); return false; } if (!q.k && q.t > 0.3 && f.st !== 'rapat') q.k = q.t; if (q.k) { const u = (q.t - q.k) / 0.3; if (u >= 1) { m.dispose(); return false; } m.scaling.setAll(Math.max(0.01, 1 - u)); return true; } const u = Math.min(1, q.t / 0.18); m.scaling.setAll(Math.max(0.01, u * (2 - u))); m.position.set(f.x, 0, f.z); m.rotationQuaternion.set(0, Math.sin(f.yaw / 2), 0, Math.cos(f.yaw / 2)); return true; });
    this.jatuh = this.jatuh.filter((q) => {
      q.t += dt; const { m, b } = q, u = Math.min(1, q.t / 0.5), lama = q.besar ? 1.5 : 0.75; b.scaling.setAll(0.2 + 0.8 * u); b.setEnabled(u < 1); m.position.y = u < 1 ? 7 * (1 - u * u) : 0; const g = u < 1 ? (1 - u) * (q.besar ? 0.5 : 2.4) : 0, s = Math.sin(g / 2); m.rotationQuaternion.set(s * 0.7, Math.sin(q.a / 2) * Math.cos(g / 2), s * 0.7, Math.cos(q.a / 2) * Math.cos(g / 2)).normalize();
      if (u >= 1 && !q.kena) { q.kena = 1; this.emit('kertas', q.x, q.besar ? 1.2 : 0.4, q.z, q.besar ? 46 : 20); if (this.cecer.length < 9) { const c = q.buat('lembar'); c.position.set(q.x, 0, q.z); c.rotationQuaternion.set(0, Math.sin(q.a), 0, Math.cos(q.a)); this.cecer.push({ m: c, t: 5 }); } }
      const k = q.t - 0.5; m.scaling.set(1, k > 0 && k < 0.12 ? 0.8 : 1, 1); if (k > lama) m.scaling.setAll(Math.max(0.01, 1 - (k - lama) * 4)); if (k > lama + 0.25) { m.dispose(); b.dispose(); return false; } return true;
    });
    this.cecer = this.cecer.filter((q) => { q.t -= dt; if (q.t < 0.5) q.m.scaling.setAll(Math.max(0.01, q.t * 2)); if (q.t <= 0) { q.m.dispose(); return false; } return true; });
  }
  // karpet merah bertepi emas: gulungannya menggelinding dari (x, z) ke arah yaw sepanjang l, lalu digulung lagi dari pangkalnya
  karpet(x, z, yaw, l) {
    if (!this.km) { const t = new DynamicTexture('karpet', { width: 256, height: 128 }, this.s, true), g = t.getContext(); g.fillStyle = '#c01327'; g.fillRect(0, 0, 256, 128); for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(90,0,12,.25)' : 'rgba(255,90,100,.14)'; g.fillRect(Math.random() * 256, Math.random() * 128, 3, 2); } for (const k of [0, 1]) { const q = (a, w) => (k ? 256 - a - w : a); g.fillStyle = '#eab23c'; g.fillRect(q(8, 14), 0, 14, 128); g.fillStyle = '#f9dc8a'; g.fillRect(q(13, 3), 0, 3, 128); g.fillStyle = '#eab23c'; g.fillRect(q(28, 4), 0, 4, 128); } t.update(); const m = this.km = new PBRMaterial('karpet', this.s); m.albedoTexture = t; m.metallic = 0; m.roughness = 0.9; m.maxSimultaneousLights = 4; m.zOffset = -3; const r = this.kg = new PBRMaterial('gulungan', this.s); r.albedoColor = new Color3(0.42, 0.01, 0.025); r.metallic = 0; r.roughness = 0.85; r.maxSimultaneousLights = 4; }
    const m = MeshBuilder.CreateGround('karpet', { width: 1.7, height: 1 }, this.s), b = MeshBuilder.CreateCylinder('gulungan', { height: 1.74, diameter: 1, tessellation: 20 }, this.s); m.material = this.km; b.material = this.kg; m.receiveShadows = true; m.isPickable = b.isPickable = false; m.rotation.y = yaw; b.rotation.set(0, yaw, Math.PI / 2, 0); this.gelaran.push({ m, b, x, z, sx: Math.sin(yaw), cz: Math.cos(yaw), l, t: 0 });
  }
  // satu pengawal: muncul di belakang f, berlari ke o dan tiba tepat saat bantingannya dihitung, lalu membetulkan jas dan melompat pergi
  kawal(m, f, o, k) { const s = [-0.95, 0.95, -0.45, 0.45][k % 4], x = f.x + Math.cos(f.yaw) * s - Math.sin(f.yaw) * 0.55, z = f.z - Math.sin(f.yaw) * s - Math.cos(f.yaw) * 0.55; m.scaling.setAll(0.01); this.pasukan.push({ m, o, x, z, tx: o ? o.x : f.x + Math.sin(f.yaw) * 5 + Math.cos(f.yaw) * s * 2, tz: o ? o.z : f.z + Math.cos(f.yaw) * 5 - Math.sin(f.yaw) * s * 2, yaw: f.yaw, t: 0 }); }
  istana(dt) {
    this.gelaran = this.gelaran.filter((q) => {
      q.t += dt; const u = Math.min(q.l, q.t * 13), w = Math.min(1, Math.max(0, (q.t - 2.3) / 0.45)), a = q.l * w * w, p = Math.max(0.02, u - a), c = (a + u) / 2, d = u < q.l ? 0.15 + 0.3 * (1 - u / q.l) : 0; if (w >= 1) { q.m.dispose(); q.b.dispose(); return false; }
      q.m.position.set(q.x + q.sx * c, 0.016, q.z + q.cz * c); q.m.scaling.z = p; const g = w > 0 ? 0.1 + 0.3 * w : d, e = w > 0 ? a : u; q.b.setEnabled(g > 0); q.b.position.set(q.x + q.sx * e, g / 2, q.z + q.cz * e); q.b.scaling.set(g, 1, g); return true;
    });
    this.pasukan = this.pasukan.filter((q) => {
      q.t += dt; const { m, o } = q, T = 0.62, u = Math.min(1, q.t / T); if (q.t < T && o?.visible) { q.tx = o.x; q.tz = o.z; } const dx = q.tx - q.x, dz = q.tz - q.z, l = Math.hypot(dx, dz) || 0.01, j = Math.max(0, l - 0.5), e = u * u * (3 - 2 * u) * 0.35 + u * 0.65; if (u < 1) q.yaw = Math.atan2(dx, dz);
      const k = q.t - T, hantam = k > -0.1 && k < 0.3 ? Math.sin(((k + 0.1) / 0.4) * Math.PI) * 0.85 : u < 1 ? 0.2 : 0, pergi = Math.max(0, (k - 0.75) / 0.35); if (pergi >= 1) { m.dispose(); return false; } const a = q.yaw / 2, b = hantam / 2;
      m.scaling.setAll(Math.max(0.01, Math.min(1, q.t / 0.12) * (1 - pergi * pergi))); m.position.set(q.x + (dx / l) * j * e, (u < 1 ? Math.abs(Math.sin(q.t * 19)) * 0.07 : 0) + pergi * 1.5, q.z + (dz / l) * j * e); m.rotationQuaternion.set(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b)); m.metadata?.langkah(q.t * 19, u < 1 ? 1 : 0); return true;
    });
  }
  // dua warga membawa bambu: melompat masuk tepat di depan f, menahannya, lalu melompat pergi
  hadang(m, f) { const d = 0.62, x = f.x + Math.sin(f.yaw) * d, z = f.z + Math.cos(f.yaw) * d, a = (f.yaw + Math.PI) / 2; m.rotationQuaternion.set(0, Math.sin(a), 0, Math.cos(a)); m.position.set(x, 0, z); m.scaling.setAll(0.01); this.rombongan.push({ m, f, x, z, t: 0, k: 0 }); }
  // stempel raksasa: bayangannya mengikuti f, jatuh saat cap() dipanggil, lalu terangkat dan meninggalkan cap SAH di tanah
  stempel(buat, f, x, z) { const q = (this.cap3 ??= { m: buat() }); Object.assign(q, { f, x, z, t: 0, j: -1, on: true }); q.m.setEnabled(true); q.m.position.set(x, 4.4, z); q.m.scaling.setAll(0.01);
    if (!q.b) { const t = new StandardMaterial('bayang', this.s); t.disableLighting = true; t.emissiveColor = new Color3(0.75, 0.05, 0.03); t.alpha = 0.35; t.zOffset = -2; q.b = MeshBuilder.CreateDisc('bayang', { radius: 1, tessellation: 36 }, this.s); q.b.rotation.x = Math.PI / 2; q.b.material = t; q.b.isPickable = false; } q.b.setEnabled(true); q.b.scaling.setAll(0.2); q.b.position.set(x, 0.014, z); }
  sah(x, z) { const q = this.cap3; if (!q?.on) return; q.j = 0; q.x = x; q.z = z; }
  tinta(x, z) { // cap SAH merah di tanah, pudar setelah beberapa detik
    if (!this.tm) { const t = new DynamicTexture('sah', 256, this.s, true), g = t.getContext(); g.clearRect(0, 0, 256, 256); g.translate(128, 128); g.rotate(-0.16); g.strokeStyle = g.fillStyle = '#e01f16'; g.lineWidth = 11; g.beginPath(); g.arc(0, 0, 116, 0, 7); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '92px Lilita, Impact'; g.fillText('SAH', 0, 6); g.font = '19px Lilita, Impact'; g.fillText('DESA KUNUHA', 0, -58); g.fillText('★ ★ ★', 0, 66); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.globalAlpha = Math.random() * 0.6; g.fillRect(Math.random() * 256 - 128, Math.random() * 256 - 128, 3, 3); } t.hasAlpha = true; t.update(); this.tm = new StandardMaterial('sah', this.s); this.tm.diffuseTexture = t; this.tm.useAlphaFromDiffuseTexture = true; this.tm.emissiveColor = new Color3(0.45, 0.45, 0.45); this.tm.specularColor = Color3.Black(); this.tm.zOffset = -2; this.noda = []; }
    const m = MeshBuilder.CreateGround('sah', { width: 2.1, height: 2.1 }, this.s); m.material = this.tm; m.isPickable = false; m.position.set(x, 0.011, z); this.noda.push({ m, t: 7 }); }
  desa(dt) {
    this.rombongan = this.rombongan.filter((q) => {
      q.t += dt; const { m, f } = q; if (!f.visible || q.t > 4) { m.dispose(); return false; } if (!q.k && q.t > 0.4 && f.st !== 'hadang') { q.k = q.t; }
      if (q.k) { const u = (q.t - q.k) / 0.45; if (u >= 1) { m.dispose(); return false; } const s = 1 - u * u; m.scaling.setAll(Math.max(0.01, s)); m.position.y = Math.sin(u * Math.PI * 0.6) * 1.3; return true; }
      const u = Math.min(1, q.t / 0.24), dorong = q.t > 0.3 ? Math.sin(q.t * 9.8) : 0, s = u < 1 ? u * (2.2 - 1.2 * u) : 1; m.scaling.setAll(Math.max(0.01, s)); m.position.set(q.x + Math.sin(f.yaw) * 0.05 * dorong, u < 1 ? Math.sin(u * Math.PI) * 0.7 : Math.abs(Math.sin(q.t * 9.8)) * 0.05, q.z + Math.cos(f.yaw) * 0.05 * dorong); return true;
    });
    const c = this.cap3; if (c?.on) {
      c.t += dt; if (c.j < 0) { if (c.f?.visible && c.t < 0.45) { c.x = c.f.x; c.z = c.f.z; } const k = Math.min(1, c.t / 0.3); c.m.scaling.setAll(Math.max(0.01, k)); c.m.position.set(c.x, 4.2 + Math.sin(c.t * 9) * 0.12, c.z); c.b.scaling.setAll(0.2 + 0.8 * k); if (c.t > 1.6) c.j = 9; }
      else { c.j += dt; const u = c.j; c.m.position.set(c.x, u < 0.1 ? 4.2 * (1 - (u / 0.1) ** 2) : u < 0.42 ? 0 : (u - 0.42) * 9, c.z); c.m.scaling.set(1, u > 0.1 && u < 0.24 ? 0.82 : 1, 1); if (u > 0.85) c.m.scaling.setAll(Math.max(0.01, 1 - (u - 0.85) * 4)); if (u > 0.1) c.b.setEnabled(false); if (u > 0.1 && !c.bekas) { c.bekas = true; if (c.j < 5) this.tinta(c.x, c.z); } if (u > 1.1) { c.on = c.bekas = false; c.m.setEnabled(false); c.b.setEnabled(false); } }
      c.b.position.set(c.x, 0.014, c.z);
    }
    if (this.noda?.length) this.noda = this.noda.filter((q) => { q.t -= dt; q.m.visibility = Math.min(1, Math.max(0, q.t)); if (q.t <= 0) { q.m.dispose(); return false; } return true; });
  }
  gerakBarang(dt) {
    this.desa(dt); this.kantor(dt); this.istana(dt);
    this.layang = this.layang.filter((q) => { q.t += dt; const u = Math.min(1, q.t / q.dur), b = q.b(); if (!b || u >= 1) { q.m.dispose(); return false; } q.m.position.set(q.a[0] + (b[0] - q.a[0]) * u, q.a[1] + (b[1] - q.a[1]) * u + Math.sin(u * Math.PI) * q.puncak, q.a[2] + (b[2] - q.a[2]) * u); q.m.rotationQuaternion.set(0, Math.sin(q.t * 9), 0, Math.cos(q.t * 9)); return true; });
    this.pan = this.pan.filter((q) => {
      q.t += dt; const { m, f } = q, k = f.kepala?.(); if (!k || !f.visible) { m.dispose(); return false; } m.setEnabled(true);
      if (q.t > 0.5 && !['dizzy', 'hit'].includes(f.st) || q.t > 5) q.lepas ||= 1;
      if (q.lepas) { if (q.lepas === 1) { q.lepas = 2; q.v = 3.4; q.p = [m.position.x, m.position.y, m.position.z]; q.a = 0; } q.v -= 9.8 * dt; q.a += dt; q.p[1] += q.v * dt; q.p[0] += dt * 1.3; m.position.set(...q.p); m.rotationQuaternion.set(0, 0, Math.sin(q.a * -4), Math.cos(q.a * -4)); if (q.p[1] < 0.2) { m.dispose(); return false; } return true; }
      q.y = Math.max(0, 2.6 * (1 - (q.t / 0.3) ** 2)); m.position.set(k.p[0], k.p[1] + q.y, k.p[2]); if (q.y > 0) m.rotationQuaternion.set(0, 0, 0, 1); else m.rotationQuaternion.set(...k.q); return true;
    });
  }
  clear() { this.sync([], [], null); for (const q of [...this.layang, ...this.pan, ...this.rombongan, ...this.duduk, ...this.jatuh, ...this.cecer, ...this.gelaran, ...this.pasukan, ...(this.noda ?? [])]) { q.m.dispose(); q.b?.dispose(); } this.duduk = []; this.jatuh = []; this.cecer = []; this.gelaran = []; this.pasukan = []; this.layang = []; this.pan = []; this.rombongan = []; this.noda &&= []; if (this.cap3?.on) { this.cap3.on = this.cap3.bekas = false; this.cap3.m.setEnabled(false); this.cap3.b.setEnabled(false); } }
}
