// Bola: mesh bermotif segi lima, menempel mulus di kaki pemain, menggelinding, dan punya jejak saat ditendang keras.
import { MeshBuilder, PBRMaterial, StandardMaterial, DynamicTexture, Color3, Quaternion, Vector3 } from './bjs.js';
import { BR, GRAV, HL, GD } from '../shared/moves.js';
import { TRIK, SPESIAL, ballPath, dribble } from '../shared/gaya.js';
import { clamp } from '../shared/m3.js';

// motif bola klasik: 12 segi lima + 20 segi enam (ikosahedron terpancung), dihitung per piksel
function motif(scene, W) {
  const H = W / 2, t = new DynamicTexture('bola', { width: W, height: H }, scene, true), g = t.getContext(), img = g.createImageData(W, H), p = (1 + Math.sqrt(5)) / 2, F = [], nm = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); };
  for (const a of [-1, 1]) for (const b of [-p, p]) F.push([...nm([0, a, b]), 2.3274, 1], [...nm([a, b, 0]), 2.3274, 1], [...nm([b, 0, a]), 2.3274, 1]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const c of [-1, 1]) F.push([...nm([a, b, c]), 2.2673, 0]); F.push([...nm([0, a / p, b * p]), 2.2673, 0], [...nm([a / p, b * p, 0]), 2.2673, 0], [...nm([b * p, 0, a / p]), 2.2673, 0]); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = (y / H) * Math.PI, u = (x / W) * Math.PI * 2, d = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)]; let m1 = -9, m2 = -9, k = 0; for (const f of F) { const q = (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / f[3]; if (q > m1) { m2 = m1; m1 = q; k = f[4]; } else if (q > m2) m2 = q; }
    const c = m1 - m2 < 0.006 ? [70, 76, 96] : k ? [22, 34, 78] : [248, 246, 238], i = (y * W + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); t.update(); t.anisotropicFilteringLevel = 8; return t;
}

export class Bola {
  constructor(scene, low, cast) {
    const m = (this.mat = new PBRMaterial('bola', scene)); m.albedoTexture = motif(scene, low ? 256 : 512); m.metallic = 0; m.roughness = 0.42; m.maxSimultaneousLights = 4; m.emissiveColor = Color3.Black();
    const bikin = () => { const b = MeshBuilder.CreateSphere('bola', { diameter: BR * 2, segments: 14 }, scene); b.material = m; b.rotationQuaternion = new Quaternion(); b.isPickable = false; cast(b); return b; };
    this.m = bikin(); this.twin = [bikin(), bikin()]; for (const b of this.twin) b.setEnabled(false);
    const tm = new StandardMaterial('titik', scene); tm.disableLighting = true; tm.emissiveColor = new Color3(1, 0.9, 0.3); tm.alpha = 0.75; tm.zOffset = -2; this.mark = MeshBuilder.CreateTorus('titik', { diameter: 0.5, thickness: 0.05, tessellation: 24 }, scene); this.mark.material = tm; this.mark.scaling.y = 0.1; this.mark.isPickable = false;
    this.p = [0, BR, 0]; this.e = [0, 0, 0]; this.key = ''; this.q = new Quaternion(); this.ax = new Vector3(); this.show(false);
  }
  show(v) { this.on = v; this.m.setEnabled(v); if (!v) { this.mark.setEnabled(false); for (const b of this.twin) b.setEnabled(false); } }
  diam(x, z) { this.show(true); this.mark.setEnabled(false); this.p = [x, BR, z]; this.key = ''; this.m.position.set(x, BR, z); this.mat.emissiveColor.set(0, 0, 0); } // pajangan di menu
  // posisi bola di badan penguasanya, dihitung dari posisi yang sedang digambar supaya tidak pernah lepas dari kaki
  path(f, time) {
    if (['gkpegang', 'gktepis', 'gklempar'].includes(f.st)) { const r = f.handFrame('R').p, l = f.handFrame('L').p; return f.st === 'gklempar' ? [r[0], r[1] + 0.05, r[2]] : [(r[0] + l[0]) / 2, (r[1] + l[1]) / 2, (r[2] + l[2]) / 2]; }
    const h = f.c.body.h, sd = f.row[17], q = f.st === 'trik' ? ballPath(f.mv, f.ct, TRIK[f.mv].dur, h, sd) : f.st === 'spesial' ? ballPath(f.mv, f.ct, SPESIAL[f.mv].dur, h, sd) : f.st === 'sepak' ? [0.1, BR, 0.48] : dribble(clamp(Math.hypot(f.row[4], f.row[5]) / 4.5, 0, 1), time), c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    const x = f.x + c * q[0] + s * q[2], z = f.z - s * q[0] + c * q[2]; return [clamp(x, -HL - GD, HL + GD), q[1], z];
  }
  update(dt, G, age, fx) {
    const s = G.snap, r = s?.b; if (!r || s.ph === 'masuk' || s.ph === 'fight' || (r[7] & 4 && (s.ph !== 'ricuh' || s.pt > 1))) { this.show(false); return; } if (!this.on) { this.show(true); this.p = [r[0], r[1], r[2]]; this.key = ''; }
    const own = r[3] >= 0 ? G.f[r[3]] : null, p = this.p, o = p.slice(), key = own ? 'f' + r[3] : 'b'; let t;
    if (own?.row) t = this.path(own, G.time); else { const a = Math.min(age, 0.1); t = [r[0] + r[4] * a, Math.max(BR, r[1] + r[5] * a - 0.5 * GRAV * a * a), r[2] + r[6] * a]; }
    if (key !== this.key) { this.key = key; this.e = [p[0] - t[0], p[1] - t[1], p[2] - t[2]]; if (Math.hypot(...this.e) > 3) this.e = [0, 0, 0]; }
    if (own) { const k = Math.exp(-15 * dt); for (let i = 0; i < 3; i++) { this.e[i] *= k; p[i] = t[i] + this.e[i]; } }
    else { const k = 1 - Math.exp(-22 * dt), far = Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]) > 2.5; for (let i = 0; i < 3; i++) { p[i] += r[4 + i] * dt; p[i] = far ? t[i] : p[i] + (t[i] - p[i]) * k; } p[1] = Math.max(BR, p[1]); }
    // menggelinding sesuai jarak tempuh
    const dx = p[0] - o[0], dz = p[2] - o[2], d = Math.hypot(dx, dz), q = this.m.rotationQuaternion; if (d > 1e-5) { this.ax.set(dz / d, 0, -dx / d); Quaternion.RotationAxisToRef(this.ax, Math.min(0.9, d / BR), this.q); this.q.multiplyToRef(q, q); q.normalize(); }
    this.m.position.set(...p); const sp = Math.hypot(r[4], r[5], r[6]), sup = r[7] & 1, api = own && own.st === 'spesial' && SPESIAL[own.mv].api && own.ct > 0.5, siap = own?.row && own.row[18] & 32;
    const g = sup || api || siap ? 0.55 + 0.35 * Math.sin(G.time * 18) : 0; const n = (G.gelap ?? 0) * 0.42; this.mat.emissiveColor.set(Math.max(g, n), Math.max(g * 0.42, n), Math.max(g * 0.08, n * 0.85)); // bola berpendar saat listrik padam
    if (sup) { for (let i = 0; i < 3; i++) fx.emit('fire', o[0] + (dx * i) / 3, p[1], o[2] + (dz * i) / 3, 4); fx.emit('jejak', p[0], p[1], p[2], 3); } else if (!own && sp > 8) fx.emit('jejak', (o[0] + p[0]) / 2, p[1], (o[2] + p[2]) / 2, 2); if ((api || siap) && Math.random() < 0.7) fx.emit('fire', p[0], p[1], p[2], 1);
    const S = own?.st === 'spesial' ? SPESIAL[own.mv] : null, hid = S?.sembunyi && own.ct > S.sembunyi[0] && own.ct < S.sembunyi[1]; this.m.setEnabled(!hid);
    const kb = S?.kembar && own.ct > 0.3 && own.ct < 1.65; this.twin.forEach((b, i) => { b.setEnabled(!!kb); if (kb) { const a = own.ct * 8 + ((i + 1) * Math.PI * 2) / 3, k = 0.85 * Math.sin(((own.ct - 0.3) / 1.35) * Math.PI); b.position.set(own.x + Math.sin(own.yaw) * 0.6 + Math.sin(a) * k, BR + 0.2 * Math.abs(Math.sin(own.ct * 11 + i)), own.z + Math.cos(own.yaw) * 0.6 + Math.cos(a) * k); b.rotationQuaternion.copyFrom(q); } });
    const high = p[1] > 0.7 && !own; this.mark.setEnabled(high); if (high) { this.mark.position.set(p[0], 0.03, p[2]); const k = 0.7 + p[1] * 0.35; this.mark.scaling.x = this.mark.scaling.z = k; }
  }
}
