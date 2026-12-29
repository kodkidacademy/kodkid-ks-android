// Arena: lapangan jalanan berpagar kawat, gawang, layar raksasa, lampu sorot (selalu sama) + tema latar & penonton (gedung, gunung, pantai).
import { MeshBuilder, Mesh, PBRMaterial, StandardMaterial, DynamicTexture, Color3, Color4, Vector3, Quaternion, HemisphericLight, DirectionalLight, ShadowGenerator, VertexBuffer, Matrix, VertexData } from './bjs.js';
import { HL, HW, GW, GH, GD, LINGKAR } from '../shared/moves.js';

const C = (h) => Color3.FromHexString(h).toLinearSpace();
const FONT = 'Lilita, Impact, sans-serif';
const PI = Math.PI, X0 = 12.7, Z0 = 7.1, PAGAR = 4.4, RAMAI = 0.14; // RAMAI = bagian bangku yang terisi; // awal tribun samping & seberang, tinggi pagar kawat
const lerp = (a, b, t) => a + (b - a) * t;

// suasana tiap arena: warna langit/kabut, lampu, tribun, baju & aksesori penonton. gear: [jenis, peluang, warna...]
const THEME = {
  gedung: { clear: [0.03, 0.035, 0.06], fog: [0.05, 0.055, 0.09], dens: 0.011, hemi: [1.15, [0.88, 0.92, 1], [0.34, 0.3, 0.3]], key: [3.1, [1, 0.96, 0.88]], rim: [2.0, [0.55, 0.7, 1]], beam: 0.05, tribun: '#2b3350',
    shirts: ['#c0392b', '#2471a3', '#1e8449', '#d4ac0d', '#e8e6df', '#2c3e50', '#af601a', '#7d3c98', '#17202a', '#d98880'], gear: [['topi', 0.1, '#c0392b', '#1f3f8f', '#f2f2ee'], ['syal', 0.16, '#e53935', '#1e88e5', '#fdd835'], ['kerudung', 0.14, '#d14b6a', '#3a7bd5', '#212121', '#f2efe6'], ['peci', 0.06, '#16161a']] },
  gunung: { clear: [0.62, 0.76, 0.9], fog: [0.7, 0.8, 0.88], dens: 0.011, hemi: [1.3, [0.85, 0.92, 1], [0.35, 0.4, 0.28]], key: [3.4, [1, 0.96, 0.86]], rim: [1.6, [0.7, 0.82, 1]], beam: 0.012, tribun: '#b08a4a',
    shirts: ['#b71c1c', '#1565c0', '#2e7d32', '#f9a825', '#4e342e', '#37474f', '#ef6c00', '#6a1b9a', '#00838f', '#e0e0e0'], gear: [['kupluk', 0.28, '#c62828', '#1565c0', '#f9a825', '#2e7d32', '#ececec'], ['syal', 0.22, '#e53935', '#fdd835', '#1e88e5', '#8e24aa'], ['kerudung', 0.18, '#5d4037', '#283593', '#00695c', '#ad1457'], ['caping', 0.08, '#dcbc72']] },
  pantai: { clear: [0.5, 0.78, 0.93], fog: [0.72, 0.87, 0.94], dens: 0.006, hemi: [1.35, [0.95, 0.97, 1], [0.5, 0.45, 0.34]], key: [3.7, [1, 0.94, 0.8]], rim: [1.5, [1, 0.86, 0.66]], beam: 0.008, tribun: '#b98b4e',
    shirts: ['#ff5d5d', '#ffd23f', '#22b8cf', '#ff922b', '#ffffff', '#51cf66', '#f06595', '#845ef7', '#e8b88a', '#c98f63'], gear: [['caping', 0.2, '#e2c27a', '#f0dca4'], ['kacamata', 0.2, '#111418', '#3a1f5c'], ['ban', 0.12, '#ff5d5d', '#22b8cf', '#ffd23f', '#f06595'], ['topi', 0.12, '#ffffff', '#ff922b', '#1e88e5'], ['kerudung', 0.12, '#ffd6e0', '#b2f2ff', '#fff3bf'], ['balon', 0.05, '#e53935', '#fdd835', '#43a047', '#1e88e5']] },
};

export class Arena {
  constructor(scene, low) {
    this.scene = scene; this.low = low; this.t = 0; this.hype = 0.3; this.env = []; this.mats = []; this.anim = []; this.kain = []; scene.fogMode = 2;
    this.lights(); this.lapangan(); this.pagar(); this.gawang(); this.stage(); this.theme('gedung');
  }
  pbr(name, col, rough = 0.8, metal = 0) { const m = new PBRMaterial(name, this.scene); m.albedoColor = typeof col === 'string' ? C(col) : col; m.roughness = rough; m.metallic = metal; m.maxSimultaneousLights = 4; return m; }
  tex(w, h, draw) { const t = new DynamicTexture('t', { width: w, height: h }, this.scene, true), g = t.getContext(); draw(g, w, h); t.update(); t.anisotropicFilteringLevel = 8; t.wrapU = t.wrapV = 1; return t; }
  lights() {
    const s = this.scene, h = this.hemi = new HemisphericLight('h', new Vector3(0, 1, 0), s); h.specular = Color3.Black();
    const k = this.key = new DirectionalLight('k', new Vector3(0.3, -1, 0.42), s); k.autoUpdateExtends = false; k.autoCalcShadowZBounds = false; k.orthoLeft = -10; k.orthoRight = 10; k.orthoTop = 8; k.orthoBottom = -8; k.shadowMinZ = 1; k.shadowMaxZ = 30; this.fokus(0, 0);
    this.rim = new DirectionalLight('b', new Vector3(-0.35, -0.55, -1), s);
    const g = this.shadow = new ShadowGenerator(this.low ? 1024 : 2048, k); g.usePercentageCloserFiltering = true; g.filteringQuality = this.low ? 2 : 1; g.bias = 0.003; g.normalBias = 0.015; g.darkness = 0.15;
  }
  fokus(x, z) { const q = 20 / 64; x = Math.round(x / q) * q; z = Math.round(z / q) * q; this.key.position.set(x - 3.6, 12, z - 5.04); } // bayangan mengikuti kamera
  cast(m) { this.shadow.addShadowCaster(m); }

  // ---------- lapangan: aspal bercat dengan coretan jalanan
  lapangan() {
    const s = this.scene, W = this.low ? 1024 : 2048, t = this.tex(W, Math.round((W * HW) / HL), (g, w, h) => {
      const m = w / (HL * 2), X = (x) => (x + HL) * m, Y = (z) => (HW - z) * m, rnd = Math.random; g.fillStyle = '#2f7f8c'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#d9503f'; g.fillRect(0, 0, X(-HL + 3.4), h); g.fillStyle = '#2d56a8'; g.fillRect(X(HL - 3.4), 0, w, h); // daerah kiper: merah & biru
      g.save(); g.globalAlpha = 0.5; for (const [c, x, z, r, k] of [['#f2c230', -5, 4.2, 1.5, 0.4], ['#f2c230', 5.2, -4.3, 1.7, 2.1], ['#37a3a3', 4.4, 3.9, 2, 1], ['#256876', -4.6, -3.8, 2.2, 3]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * PI * 2, q = r * (1 + 0.22 * Math.sin(a * 5 + k) + 0.12 * Math.sin(a * 9)); g.lineTo(X(x + Math.cos(a) * q), Y(z + Math.sin(a) * q)); } g.fill(); } g.restore();
      for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() < 0.6 ? `rgba(15,20,30,${rnd() * 0.13})` : `rgba(255,255,255,${rnd() * 0.08})`; const q = 1 + rnd() * 3; g.fillRect(rnd() * w, rnd() * h, q, q); }
      for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(20,24,34,${rnd() * 0.07})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 20 + rnd() * 110, 10 + rnd() * 40, rnd() * 3, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(18,24,36,.4)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (rnd() - 0.5) * 120; y += (rnd() - 0.5) * 90; g.lineTo(x, y); } g.stroke(); } // retak aspal
      g.strokeStyle = '#f4f2e8'; g.lineWidth = 0.1 * m; g.strokeRect(0.12 * m, 0.12 * m, w - 0.24 * m, h - 0.24 * m); g.beginPath(); g.moveTo(X(0), 0); g.lineTo(X(0), h); g.stroke();
      for (const k of [-1, 1]) { g.beginPath(); g.arc(X(k * HL), Y(0), LINGKAR * m, k < 0 ? -PI / 2 : PI / 2, k < 0 ? PI / 2 : PI * 1.5); g.stroke(); g.beginPath(); g.arc(X(k * (HL - 4.4)), Y(0), 0.1 * m, 0, 7); g.fillStyle = '#f4f2e8'; g.fill(); }
      const cx = X(0), cy = Y(0); g.fillStyle = '#f7d436'; g.beginPath(); g.arc(cx, cy, 1.9 * m, 0, 7); g.fill(); g.lineWidth = 0.12 * m; g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const tx = (a, px, y, c, o, lw) => { g.font = `${px * m}px ${FONT}`; g.lineWidth = lw * m; g.strokeStyle = o; g.strokeText(a, cx, cy + y * m); g.fillStyle = c; g.fillText(a, cx, cy + y * m); };
      tx('KUNUHA', 0.86, -0.3, '#e2312d', '#ffffff', 0.26); tx('KUNUHA', 0.86, -0.3, '#e2312d', '#16306f', 0.1); tx('STREET SOCCER', 0.46, 0.55, '#16306f', '#ffffff', 0.1);
    });
    const m = this.pbr('lapangan', '#c9cbd0', 0.86); m.albedoTexture = t; const f = MeshBuilder.CreateGround('lapangan', { width: HL * 2, height: HW * 2 }, s); f.material = m; f.receiveShadows = true;
    const a = this.tex(256, 256, (g) => this.concrete(g)); a.uScale = 10; a.vScale = 6; const am = this.pbr('aspal', '#ffffff', 0.85); am.albedoTexture = a; const o = MeshBuilder.CreateGround('pinggir', { width: X0 * 2, height: Z0 * 2 }, s); o.position.y = -0.008; o.material = am; o.receiveShadows = true;
  }
  concrete(g) { g.fillStyle = '#23242b'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#1a1b21'; g.lineWidth = 5; g.strokeRect(0, 0, 256, 256); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`; g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); } }

  // kain jaring yang bisa bergelombang: petak nu x nv; lubang(u,v) = petak yang dibuang; at(u,v) -> posisi dunia; n = arah getaran
  jaring(nu, nv, at, n, mat, lubang = () => false, uv = [1, 1]) {
    const P = [], U = [], I = [], N = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...at(i / nu, j / nv)); U.push((i / nu) * uv[0], (j / nv) * uv[1]); N.push(...n); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (!lubang((i + 0.5) / nu, (j + 0.5) / nv)) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const m = new Mesh('jaring', this.scene), vd = new VertexData(); Object.assign(vd, { positions: P, indices: I, uvs: U, normals: N }); vd.applyToMesh(m, true); m.material = mat; m.isPickable = false; this.kain.push({ m, base: Float32Array.from(P), n, g: [] });
  }
  getar(x, y, z, pow, r = 1.1) { // hentakan bola pada pagar atau jaring gawang terdekat
    let best = null, bd = 1.4; for (const k of this.kain) { const b = k.base; for (let i = 0; i < b.length; i += 3) { const d = Math.hypot(b[i] - x, b[i + 1] - y, b[i + 2] - z); if (d < bd) { bd = d; best = k; } } } if (best) best.g.push({ x, y, z, p: pow, t: 0, r });
  }
  kawat(alpha, tebal, col) {
    const t = this.tex(128, 128, (g) => { g.clearRect(0, 0, 128, 128); g.strokeStyle = col; g.lineWidth = tebal; for (let i = -128; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); } }); t.hasAlpha = true;
    const m = new StandardMaterial('kawat', this.scene); m.diffuseTexture = t; m.useAlphaFromDiffuseTexture = true; m.emissiveColor = new Color3(0.35, 0.36, 0.4); m.specularColor = Color3.Black(); m.alpha = alpha; m.backFaceCulling = false; m.disableDepthWrite = true; return m;
  }
  pagar() {
    const s = this.scene, km = this.kawat(0.62, 5, '#cdd3dc'), kd = this.kawat(0.065, 4, '#e8ecf2'), tiang = [], X = HL + 0.06, Z = HW + 0.06;
    this.jaring(50, 11, (u, v) => [lerp(-HL, HL, u), v * PAGAR, HW], [0, 0, 1], km, undefined, [21, 4.4]); this.jaring(30, 8, (u, v) => [lerp(-HL, HL, u), v * PAGAR, -HW], [0, 0, 1], kd, undefined, [21, 4.4]); // sisi kamera nyaris tembus pandang
    for (const k of [-1, 1]) this.jaring(32, 11, (u, v) => [k * HL, v * PAGAR, lerp(-HW, HW, u)], [1, 0, 0], km, (u, v) => Math.abs(u - 0.5) < 0.125 && v < 5 / 11, [12.4, 4.4]);
    const bar = (x0, y0, z0, x1, y1, z1, d) => { const a = new Vector3(x0, y0, z0), b = new Vector3(x1, y1, z1), m = MeshBuilder.CreateCylinder('tiang', { height: Vector3.Distance(a, b), diameter: d, tessellation: 8 }, s); m.position = a.add(b).scale(0.5); if (x0 !== x1) m.rotation.z = PI / 2; else if (z0 !== z1) m.rotation.x = PI / 2; tiang.push(m); };
    for (let i = 0; i <= 7; i++) bar(-HL + i * 3, 0, Z, -HL + i * 3, PAGAR, Z, 0.09); bar(-HL, PAGAR, Z, HL, PAGAR, Z, 0.08);
    for (const k of [-1, 1]) { for (const z of [-HW, -3.7, 3.7]) bar(k * X, 0, z, k * X, PAGAR, z, 0.09); bar(k * X, PAGAR, -HW, k * X, PAGAR, HW, 0.08); bar(k * X, GH + 0.06, -HW, k * X, GH + 0.06, HW, 0.06); }
    const pm = Mesh.MergeMeshes(tiang, true, true); pm.material = this.pbr('tiang', '#4b5568', 0.4, 0.5); pm.isPickable = false; this.cast(pm);
    // papan iklan mengelilingi lapangan
    const iklan = (u0, w) => this.tex(Math.round(w * 85), 128, (g, W, h) => { const c = ['#e2312d', '#1f9d4a', '#1d4fbf', '#f08a1d', '#8e2fa8', '#0f8a8a'], a = ['PECEL LELE', 'SOTO AYAM', 'BAKSO URAT', 'ES TEH 3000', 'CUCI MOTOR', 'PULSA MURAH', 'SEBLAK PEDAS', 'SEWA TIKAR'], n = Math.max(1, Math.round(W / 256)), q = W / n; for (let i = 0; i < n; i++) { const x = i + u0, k = c[x % c.length]; g.fillStyle = x % 2 ? k : '#f3efe2'; g.fillRect(i * q, 0, q + 1, h); g.fillStyle = x % 2 ? '#f7d436' : k; g.fillRect(i * q, 0, q + 1, 9); g.fillRect(i * q, h - 9, q + 1, 9); g.fillStyle = x % 2 ? '#ffffff' : k; g.font = `52px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a[x % a.length], (i + 0.5) * q, h / 2 + 3, q * 0.9); } });
    const papan = (x, z, w, ry, u0) => { const m = this.pbr('papan', '#ffffff', 0.8); m.albedoTexture = iklan(u0, w); m.backFaceCulling = false; const b = MeshBuilder.CreatePlane('papan', { width: w, height: 0.72 }, s); b.position.set(x, 0.36, z); b.rotation.y = ry; b.material = m; b.receiveShadows = true; };
    papan(0, HW + 0.02, HL * 2, 0, 0); const w = HW - GW - 0.05; for (const k of [-1, 1]) for (const q of [-1, 1]) papan(k * (HL + 0.02), q * (GW + 0.05 + w / 2), w, (k * PI) / 2, 3 + k + (q > 0 ? 2 : 0));
    const tepi = MeshBuilder.CreateBox('tepi', { width: HL * 2 + 0.2, height: 0.14, depth: 0.1 }, s); tepi.position.set(0, 0.07, -HW - 0.05); tepi.material = this.pbr('tepi', '#f7d436', 0.6);
  }
  gawang() {
    const s = this.scene, wm = this.pbr('mistar', '#ffffff', 0.35), net = this.kawat(0.85, 5, '#ffffff'), y1 = GH * 0.9;
    for (const k of [-1, 1]) {
      const a = [], c = (h, x, y, z, rx, rz, d = 0.11) => { const m = MeshBuilder.CreateCylinder('mistar', { height: h, diameter: d, tessellation: 12 }, s); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); a.push(m); }, xb = k * (HL + GD), xm = k * (HL + GD / 2);
      for (const q of [-1, 1]) { c(GH, k * HL, GH / 2, q * GW, 0, 0); c(y1, xb, y1 / 2, q * GW, 0, 0, 0.05); c(GD + 0.03, xm, (GH + y1) / 2, q * GW, 0, PI / 2 + k * -0.18, 0.05); c(GD, xm, 0.04, q * GW, 0, PI / 2, 0.05); } c(GW * 2 + 0.11, k * HL, GH, 0, PI / 2, 0); c(GW * 2, xb, y1, 0, PI / 2, 0, 0.05);
      const m = Mesh.MergeMeshes(a, true, true); m.material = wm; m.isPickable = false; this.cast(m);
      this.jaring(14, 9, (u, v) => [xb, v * y1, lerp(-GW, GW, u)], [1, 0, 0], net, undefined, [5, 3]); for (const q of [-1, 1]) this.jaring(6, 9, (u, v) => [k * (HL + u * GD), v * lerp(GH, y1, u), q * GW], [0, 0, 1], net, undefined, [1.8, 3]); this.jaring(14, 5, (u, v) => [k * (HL + v * GD), lerp(GH, y1, v), lerp(-GW, GW, u)], [0, 1, 0], net, undefined, [5, 1.8]);
    }
  }
  stage() { // layar raksasa di belakang tribun seberang + tiang lampu sorot
    const s = this.scene, m = this.pbr('bingkai', '#2a2c38', 0.45), z = 14.9, y = 6.1; this.led = new StandardMaterial('led', s); this.led.disableLighting = true;
    this.tronTex = new DynamicTexture('tron', { width: 1024, height: 512 }, s, true); const tm = new StandardMaterial('tron', s); tm.disableLighting = true; tm.emissiveTexture = this.tronTex; tm.emissiveColor = Color3.Black(); tm.fogEnabled = false; const tr = MeshBuilder.CreatePlane('tron', { width: 8.4, height: 4.2 }, s); tr.position.set(0, y, z - 0.2); tr.material = tm;
    const box = (w, h, d, x, yy, zz, mt = m) => { const b = MeshBuilder.CreateBox('bingkai', { width: w, height: h, depth: d }, s); b.position.set(x, yy, zz); b.material = mt; return b; }; box(8.9, 4.7, 0.3, 0, y, z); for (const x of [-3.6, 3.6]) box(0.3, 4.2, 0.3, x, 2, z); for (const k of [-1, 1]) box(8.9, 0.1, 0.34, 0, y + k * 2.4, z, this.led); this.tron('KUNUHA', 'STREET SOCCER', '#e2312d');
    const bm = this.beamMat = new StandardMaterial('berkas', s); bm.disableLighting = true; bm.emissiveColor = new Color3(0.55, 0.62, 0.8); bm.alphaMode = 1; bm.backFaceCulling = false; bm.disableDepthWrite = true; bm.fogEnabled = false; this.beams = []; const lamp = new StandardMaterial('lampu', s); lamp.disableLighting = true; lamp.emissiveColor = new Color3(1, 0.97, 0.88);
    for (const x of [-12.1, 12.1]) {
      const p = MeshBuilder.CreateCylinder('tiang', { height: 9, diameter: 0.22, tessellation: 10 }, s); p.position.set(x, 4.5, 6.9); p.material = m; const h = box(2.2, 1.1, 0.2, x, 9.1, 6.8); h.rotation.set(0.5, Math.atan2(x, 6), 0); for (let i = 0; i < 6; i++) { const l = MeshBuilder.CreateSphere('lampu', { diameter: 0.34, segments: 6 }, s); l.parent = h; l.position.set(-0.7 + (i % 3) * 0.7, i < 3 ? 0.26 : -0.26, -0.12); l.material = lamp; }
      const c = MeshBuilder.CreateCylinder('berkas', { height: 12, diameterTop: 0.9, diameterBottom: 6, tessellation: 20, cap: 0 }, s); c.setPivotPoint(new Vector3(0, 6, 0)); c.position.set(x, 3, 6.7); c.rotation.set(0.55, 0, x > 0 ? -0.62 : 0.62); c.material = bm; c.isPickable = false; this.beams.push(c);
    }
  }
  tron(big, small, col) { const t = this.tronTex, g = t.getContext(), w = 1024, h = 512; const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0d1330'); gr.addColorStop(1, '#2a0d1c'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = col; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(0, 350); g.lineTo(w, 290); g.lineTo(w, 430); g.lineTo(0, 490); g.fill(); g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; let px = 250; g.font = `${px}px ${FONT}`; px = Math.min(250, (px * 930) / g.measureText(big).width); g.font = `${px}px ${FONT}`; g.lineWidth = 26; g.strokeStyle = '#fff'; g.strokeText(big, w / 2, 190); g.lineWidth = 10; g.strokeStyle = '#111'; g.strokeText(big, w / 2, 190); g.fillStyle = '#f7d436'; g.fillText(big, w / 2, 190); px = 72; g.font = `${px}px ${FONT}`; px = Math.min(72, (px * 900) / g.measureText(small).width); g.font = `${px}px ${FONT}`; g.save(); g.translate(w / 2, 392); g.rotate(-0.058); g.fillStyle = '#fff'; g.fillText(small, 0, 0); g.restore(); t.update(); this.led.emissiveColor = C(col); }

  // ---------- tema: buang latar & penonton lama, bangun yang baru
  theme(id) {
    if (!THEME[id]) id = 'gedung'; if (this.id === id) return; this.id = id; const T = THEME[id], s = this.scene;
    const mats = new Set(this.mats); for (const m of this.env) { if (m.material) mats.add(m.material); m.dispose(false, false); } for (const m of mats) m.dispose(false, true); this.env = []; this.mats = []; this.anim = [];
    s.clearColor = new Color4(...T.clear, 1); s.fogDensity = T.dens; s.fogColor = new Color3(...T.fog);
    this.hemi.intensity = T.hemi[0]; this.hemi.diffuse = new Color3(...T.hemi[1]); this.hemi.groundColor = new Color3(...T.hemi[2]);
    this.key.intensity = T.key[0]; this.key.diffuse = new Color3(...T.key[1]); this.rim.intensity = T.rim[0]; this.rim.diffuse = new Color3(...T.rim[1]); this.beamMat.alpha = T.beam;
    const em = (this.em = new StandardMaterial('latar', s)); em.specularColor = Color3.Black(); em.maxSimultaneousLights = 3; this.own(em);
    this.ground(id); this[id](); this.crowd(T);
  }
  suasana() { const T = THEME[this.id]; this.rim.diffuse = new Color3(...T.rim[1]); this.led.emissiveColor = C('#e2312d'); } // pulihkan lampu setelah RUSUH
  own(x) { (x.getActiveTextures ? this.mats : this.env).push(x); return x; } // material dibuang terpisah supaya tidak dua kali
  kit(name, parts, mat) {
    const s = this.scene, ms = parts.map(([k, d, p = [0, 0, 0], r = [0, 0, 0], c = '#888888']) => {
      const m = k === 'box' ? MeshBuilder.CreateBox('', { width: d[0], height: d[1], depth: d[2] }, s)
        : k === 'cyl' ? MeshBuilder.CreateCylinder('', { height: d[0], diameterBottom: d[1], diameterTop: d[2] ?? d[1], tessellation: d[3] ?? 10 }, s)
          : k === 'tor' ? MeshBuilder.CreateTorus('', { diameter: d[0], thickness: d[1], tessellation: 14 }, s) : MeshBuilder.CreateSphere('', { diameterX: d[0], diameterY: d[1] ?? d[0], diameterZ: d[2] ?? d[0], segments: d[3] ?? 6 }, s);
      m.position.set(...p); m.rotation.set(...r); return paint(m, C(c));
    });
    const out = Mesh.MergeMeshes(ms, true, true); out.name = name; out.material = mat ?? this.em; out.isPickable = false; return out;
  }
  still(name, parts, mat) { const m = this.own(this.kit(name, parts, mat)); m.freezeWorldMatrix(); return m; }
  many(name, parts, list) { const m = this.own(this.kit(name, parts)), M = new Float32Array(list.length * 16); list.forEach(([x, y, z, ry = 0, k = 1], i) => Matrix.Compose(new Vector3(k, k, k), Quaternion.RotationYawPitchRoll(ry, 0, 0), new Vector3(x, y, z)).copyToArray(M, i * 16)); m.thinInstanceSetBuffer('matrix', M, 16, true); m.alwaysSelectAsActiveMesh = true; return m; }
  sign(text, w, h, x, y, z, ry, bg, fg, glow = 0.35) {
    const s = this.scene, t = this.tex(512, Math.max(32, Math.round((512 * h) / w)), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = Math.max(4, H * 0.06); g.strokeRect(g.lineWidth, g.lineWidth, W - g.lineWidth * 2, H - g.lineWidth * 2); g.globalAlpha = 1; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = H * 0.6; g.font = `${px}px ${FONT}`; px = Math.min(px, (px * W * 0.86) / g.measureText(text).width); g.font = `${px}px ${FONT}`; g.fillText(text, W / 2, H / 2 + px * 0.06); });
    const p = this.own(MeshBuilder.CreatePlane('papan', { width: w, height: h, sideOrientation: Mesh.DOUBLESIDE }, s)), m = new StandardMaterial('papan', s); m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveColor = new Color3(glow, glow, glow); m.specularColor = Color3.Black(); p.material = m; p.position.set(x, y, z); p.rotation.y = ry ?? Math.atan2(x, z); p.isPickable = false; return p;
  }
  ground(id) { // tanah di luar lapangan
    const s = this.scene, big = id === 'gedung' ? 70 : 150, f = this.own(MeshBuilder.CreateGround('tanah', { width: big, height: big }, s)), rnd = Math.random; f.position.y = -0.03; f.isPickable = false;
    const draw = {
      gedung: (g) => this.concrete(g),
      gunung: (g) => { g.fillStyle = '#4f7d34'; g.fillRect(0, 0, 256, 256); const c = ['rgba(40,80,25,.5)', 'rgba(110,160,60,.45)', 'rgba(170,190,80,.4)']; for (let i = 0; i < 900; i++) { g.strokeStyle = c[i % 3]; g.lineWidth = 2; const x = rnd() * 256, y = rnd() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 6, y - 5 - rnd() * 6); g.stroke(); } },
      pantai: (g) => { g.fillStyle = '#e9d3a0'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(170,130,70,.22)' : 'rgba(255,248,220,.3)'; g.fillRect(rnd() * 256, rnd() * 256, 2, 2); } g.strokeStyle = 'rgba(180,140,80,.16)'; g.lineWidth = 4; for (let i = 0; i < 7; i++) { g.beginPath(); for (let x = 0; x <= 256; x += 16) g.lineTo(x, i * 37 + 8 * Math.sin((x / 256) * PI * 4 + i)); g.stroke(); } },
    }[id];
    const t = this.tex(256, 256, draw); t.uScale = t.vScale = { gedung: 28, gunung: 54, pantai: 40 }[id]; const m = this.pbr('tanah', '#ffffff', 0.85); m.albedoTexture = t; f.material = m;
  }
  langit(a, b, c) { // kubah langit bergradasi
    const s = this.scene, sk = this.tex(32, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, a); gr.addColorStop(0.42, b); gr.addColorStop(0.5, c); gr.addColorStop(1, c); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const dome = this.own(MeshBuilder.CreateSphere('langit', { diameter: 160, segments: 16, sideOrientation: Mesh.BACKSIDE }, s)), dm = new StandardMaterial('langit', s); dm.disableLighting = true; dm.emissiveTexture = sk; dm.fogEnabled = false; dome.material = dm; dome.isPickable = false;
  }
  awan(R, n) {
    const cm = new StandardMaterial('awan', this.scene); cm.disableLighting = true; cm.emissiveColor = new Color3(1, 1, 1); cm.alpha = 0.82; cm.fogEnabled = false; this.own(cm); const cl = [];
    for (let i = 0; i < n; i++) { const a = R() * PI * 2, d = 42 + R() * 20, x = Math.sin(a) * d, z = Math.cos(a) * d, y = 17 + R() * 16; for (let j = 0; j < 3; j++) cl.push(['sph', [9 + R() * 6, 2.4 + R() * 1.6, 5 + R() * 3, 6], [x + (j - 1) * 4, y + R(), z + (R() - 0.5) * 2], [0, 0, 0], '#ffffff']); }
    const c = this.own(this.kit('awan', cl, cm)); this.anim.push((dt) => { c.rotation.y += dt * 0.004; });
  }

  // ---------- latar tiap arena (semua di luar tribun; sisi kamera, z negatif, dibiarkan lega)
  gedung() { // gelanggang olahraga: dinding, jendela, rangka baja, spanduk
    const p = [], D = 21, X = 26, wall = '#39456b', strip = '#e2312d', steel = '#59637c', tiang = '#2c3555', H = 13, n0 = [0, 0, 0];
    p.push(['box', [X * 2, H, 0.5], [0, H / 2, D], n0, wall], ['box', [0.5, H, 60], [-X, H / 2, 0], n0, wall], ['box', [0.5, H, 60], [X, H / 2, 0], n0, wall], ['box', [X * 2, 0.7, 0.2], [0, 4.6, D - 0.3], n0, strip], ['box', [X * 2, 0.25, 0.2], [0, 5.3, D - 0.3], n0, '#f7d436'], ['box', [X * 2, 0.3, 46], [0, 13.1, 3], n0, '#232a44']);
    for (const k of [-1, 1]) p.push(['box', [0.2, 0.7, 60], [k * (X - 0.3), 4.6, 0], n0, strip], ['box', [0.2, 0.25, 60], [k * (X - 0.3), 5.3, 0], n0, '#f7d436']);
    for (let x = -24; x <= 24; x += 6) p.push(['box', [0.6, H, 0.6], [x, H / 2, D - 0.5], n0, tiang]); for (let z = -18; z <= 18; z += 6) for (const k of [-1, 1]) p.push(['box', [0.6, H, 0.6], [k * (X - 0.5), H / 2, z], n0, tiang]);
    for (let z = -12; z <= 18; z += 6) { for (const y of [12.4, 10.9]) p.push(['box', [X * 2, 0.25, 0.25], [0, y, z], n0, steel]); for (let x = -24; x < 24; x += 3) p.push(['box', [0.12, 2.1, 0.12], [x + 1.5, 11.65, z], [0, 0, (x / 3) % 2 ? 0.78 : -0.78], steel]); } this.still('gor', p);
    const nyala = (name, col, list) => { const m = new StandardMaterial(name, this.scene); m.disableLighting = true; m.emissiveColor = new Color3(...col); this.own(m); this.still(name, list, m); }, w = [], n = [];
    for (let x = -21; x <= 21; x += 6) w.push(['box', [4, 1.9, 0.1], [x, 9, D - 0.32], n0, '#ffffff']); for (let z = -15; z <= 15; z += 6) for (const k of [-1, 1]) w.push(['box', [0.1, 1.9, 4], [k * (X - 0.32), 9, z], n0, '#ffffff']); nyala('jendela', [0.42, 0.6, 0.85], w);
    for (let x = -18; x <= 18; x += 9) for (const z of [-4, 4, 12]) n.push(['box', [2.4, 0.12, 0.5], [x, 10.6, z], n0, '#ffffff']); nyala('neon', [1, 0.98, 0.9], n);
    this.sign('GOR KUNUHA JAYA', 9, 1.3, -15.5, 7, D - 1, 0, '#16306f', '#f7d436', 0.5); this.sign('PIALA GANG SENGGOL', 9, 1.3, 15.5, 7, D - 1, 0, '#e2312d', '#ffffff', 0.5);
    for (const k of [-1, 1]) this.sign(k < 0 ? 'MERAH JUARA!' : 'BIRU JUARA!', 7, 1.2, k * (X - 1), 6.9, 3, (k * PI) / 2, k < 0 ? '#e2312d' : '#1d4fbf', '#ffffff', 0.45);
  }
  gunung() {
    const R = this.rand(5), low = this.low; this.langit('#5f9fe0', '#9cc8ee', '#d6e8f2'); this.awan(R, 12);
    const mt = []; for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2 + R() * 0.3, d = 52 + R() * 8, h = 17 + R() * 14, D = 30 + R() * 12, ry = R() * 3; mt.push(['cyl', [h, D, 0.6, 7], [Math.sin(a) * d, h / 2 - 1, Math.cos(a) * d], [0, ry, 0], i % 2 ? '#4f6f7a' : '#5b7d6a'], ['cyl', [h * 0.3, D * 0.3 + 0.5, 0.55, 7], [Math.sin(a) * d, h * 0.85 - 1.02, Math.cos(a) * d], [0, ry, 0], '#e4eef2']); } this.still('gunung', mt);
    const hill = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + 0.3, d = 41 + R() * 7; hill.push(['sph', [16 + R() * 9, 7 + R() * 4, 13 + R() * 8, 8], [Math.sin(a) * d, -0.8, Math.cos(a) * d], [0, a, 0], i % 2 ? '#5e9440' : '#6ea64a']); }
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { const x = sx * (21 + i * 2.2), y = 0.4 + i * 0.9; hill.push(['box', [2.4, y * 2, 34], [x, 0, 2], [0, 0, 0], '#6b5236']); for (let r = 0; r < 2; r++) hill.push(['cyl', [34, 0.9, 0.9, 7], [x + (r - 0.5) * 1.05, y + 0.3, 2], [PI / 2, 0, 0], r ? '#2f7a3a' : '#3d8a45']); } this.still('bukit', hill); // kebun teh bertingkat
    const pine = [['cyl', [0.9, 0.22, 0.2, 5], [0, 0.45, 0], [0, 0, 0], '#5a3e26'], ['cyl', [2.4, 2.2, 0.05, 7], [0, 1.9, 0], [0, 0, 0], '#2c5a34'], ['cyl', [1.9, 1.6, 0.05, 7], [0, 3.0, 0], [0, 0, 0], '#336a3c'], ['cyl', [1.4, 1.0, 0.02, 7], [0, 3.9, 0], [0, 0, 0], '#3c7844']], pts = [];
    for (let i = 0; i < (low ? 70 : 170); i++) { const x = (R() - 0.5) * 84, z = -4 + R() * 46; if (z < 17 && Math.abs(x) < 33) continue; pts.push([x, 0, z, R() * 6, 0.9 + R() * 1.1]); } this.many('pinus', pine, pts);
    const villa = (x, z, ry) => [['box', [3.4, 2.2, 2.8], [x, 1.1, z], [0, ry, 0], '#8a5a34'], ['cyl', [3.8, 2.6, 2.6, 3], [x, 2.75, z], [0, ry, PI / 2], '#b23a2a'], ['box', [0.8, 1.5, 0.05], [x + Math.sin(ry) * 1.42, 0.75, z + Math.cos(ry) * 1.42], [0, ry, 0], '#4a2e18']]; this.still('vila', [...villa(-13, 24, PI), ...villa(14, 25, PI - 0.3), ...villa(-22, 27, PI / 2 + 0.6)]);
    const bus = []; [-15.5, -5.6, 5.6, 15.5].forEach((x, i) => bus.push(['cyl', [5.4, 0.09, 0.07, 6], [x, 2.7, 15.6], [0, 0, 0], '#c9a25a'], ['box', [0.7, 2.6, 0.04], [x + 0.4, 4, 15.6], [0, 0, 0.06], ['#e2312d', '#f7d436', '#1f9d4a', '#1d4fbf'][i]])); this.still('umbul', bus);
    this.sign('PUNCAK KUNUHA · 1.500 MDPL', 6.4, 1.1, 10.4, 4.9, 16.4, 0, '#5a3e26', '#f6e7c1', 0.3); this.sign('AWAS BOLA LONGSOR!', 5, 0.95, -10.4, 4.8, 16.4, 0, '#f2c230', '#3a2a1a', 0.3);
  }
  pantai() {
    const R = this.rand(9), low = this.low, s = this.scene, n0 = [0, 0, 0], rnd = Math.random; this.langit('#2f9be0', '#86d0f2', '#e3f5fa'); this.awan(R, 9);
    // matahari, laut beriak, buih ombak yang datang bergantian
    const sm = new StandardMaterial('surya', s); sm.disableLighting = true; sm.emissiveColor = new Color3(1, 0.97, 0.8); sm.fogEnabled = false; this.own(sm); const sun = this.own(MeshBuilder.CreateSphere('surya', { diameter: 7, segments: 12 }, s)); sun.position.set(-26, 27, 66); sun.material = sm;
    const st = this.tex(512, 512, (g) => { const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#1587b8'); gr.addColorStop(0.6, '#1ea6c8'); gr.addColorStop(1, '#4fd0d4'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 420; i++) { const x = rnd() * 512, y = rnd() * 512, l = 12 + rnd() * 60; g.strokeStyle = `rgba(255,255,255,${0.08 + rnd() * 0.3})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 4, x + l, y); g.stroke(); } });
    st.uScale = 9; const laut = this.own(MeshBuilder.CreateGround('laut', { width: 190, height: 62 }, s)), lm = this.pbr('laut', '#ffffff', 0.35); lm.albedoTexture = st; laut.position.set(0, 0.04, 53); laut.material = lm; laut.isPickable = false;
    const bt = this.tex(512, 64, (g) => { g.clearRect(0, 0, 512, 64); for (let i = 0; i < 240; i++) { const x = rnd() * 512, y = 32 + Math.sin((x / 512) * PI * 6) * 10 + (rnd() - 0.5) * 24; g.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.6})`; g.beginPath(); g.ellipse(x, y, 5 + rnd() * 12, 2 + rnd() * 4, 0, 0, 7); g.fill(); } }); bt.hasAlpha = true; bt.uScale = 8; const bm = new StandardMaterial('buih', s); bm.diffuseTexture = bt; bm.useAlphaFromDiffuseTexture = true; bm.emissiveColor = new Color3(0.75, 0.75, 0.75); bm.specularColor = Color3.Black(); this.own(bm);
    const buih = [0, 1, 2].map((i) => { const b = this.own(MeshBuilder.CreateGround('buih', { width: 190, height: 2.2 }, s)); b.material = bm; b.isPickable = false; b.position.set(i * 7, 0.06 + i * 0.01, 22); return b; }); let w = 0;
    this.anim.push((dt) => { w += dt; st.uOffset = Math.sin(w * 0.12) * 0.1; buih.forEach((b, i) => { const u = (w * 0.11 + i / 3) % 1; b.position.z = 33 - u * 11.4; b.scaling.z = 0.5 + u; b.visibility = Math.sin(u * PI); }); });
    const p = [['sph', [30, 9, 14, 8], [34, -0.5, 74], n0, '#4f9a62'], ['sph', [20, 6, 10, 8], [20, -0.5, 72], n0, '#5fae6e'], ['cyl', [13, 16, 1.4, 8], [-40, 5, 72], n0, '#5d8f86']]; // pulau jauh
    const jukung = (x, z, c, ry) => { const cx = Math.cos(ry), sx = Math.sin(ry), at = (u, v, y) => [x + u * cx + v * sx, y, z - u * sx + v * cx]; p.push(['sph', [5.4, 1.1, 1.1, 8], at(0, 0, 0.35), [0, ry, 0], c], ['box', [4.2, 0.1, 0.7], at(0, 0, 0.78), [0, ry, 0], '#f4efe0'], ['cyl', [4.6, 0.1, 0.07, 6], at(0.3, 0, 2.9), n0, '#8a5a34'], ['cyl', [3.6, 2.5, 0.05, 3], at(-0.4, 0, 3.3), [0, ry, 0], '#ffffff']); for (const v of [-1.7, 1.7]) p.push(['box', [4.4, 0.14, 0.14], at(0, v, 0.3), [0, ry, 0], '#f4efe0']); for (const u of [-1.2, 1.2]) p.push(['box', [0.09, 0.09, 3.5], at(u, 0, 0.75), [0, ry, 0], '#c9a25a']); }; // perahu bercadik
    jukung(-15, 39, '#e2312d', 0.3); jukung(12, 44, '#1d4fbf', -0.4); jukung(27, 37, '#f2c230', 0.2); jukung(-31, 47, '#1f9d4a', 0.1);
    const warung = (x, z, c) => { p.push(['box', [4.6, 1.1, 1.6], [x, 0.55, z], n0, '#8a5a34'], ['box', [4.8, 0.1, 1.9], [x, 1.13, z], n0, c], ['cyl', [1.5, 7.6, 2.2, 4], [x, 3.9, z], [0, PI / 4, 0], '#c6a052']); for (const u of [-2.1, 2.1]) for (const v of [-1, 1.2]) p.push(['cyl', [3.2, 0.12, 0.1, 6], [x + u, 1.6, z + v], n0, '#c9a25a']); for (let i = 0; i < 6; i++) p.push(['sph', [0.34, 0.4, 0.34, 5], [x - 1.8 + i * 0.7, 1.4, z - 0.3], n0, i % 2 ? '#4f9a3a' : '#8fc04a']); };
    warung(-21.5, 17.5, '#22b8cf'); warung(21.5, 17.5, '#ff922b'); this.still('pantai', p); this.sign('ES KELAPA MUDA 8000', 4.6, 0.85, -21.5, 2.75, 15.4, 0, '#1f9d4a', '#ffffff', 0.35); this.sign('SEWA BAN & TIKAR', 4.6, 0.85, 21.5, 2.75, 15.4, 0, '#e2312d', '#ffffff', 0.35); this.sign('PANTAI KUNUHA INDAH', 6.2, 1.1, -9.8, 5.0, 16.2, 0, '#0f8a8a', '#ffffff', 0.35);
    for (const c of ['#e2312d', '#1d4fbf', '#f2c230', '#1f9d4a']) this.many('payung', [['cyl', [2.6, 0.07, 0.07, 6], [0, 1.3, 0], n0, '#e8e2d0'], ['cyl', [0.6, 3, 0.1, 10], [0, 2.6, 0], n0, c], ['cyl', [0.22, 1.05, 0.08, 10], [0, 2.86, 0], n0, '#ffffff'], ['box', [0.9, 0.06, 2], [0.8, 0.06, 0], [0, 0.2, 0], '#f3e3c0']], Array.from({ length: low ? 3 : 6 }, () => [(R() - 0.5) * 60, 0, 16.5 + R() * 4.2, R() * 6, 1]));
    // pohon kelapa: batang melengkung, daun menjuntai, buah
    const palm = []; let px = 0, py = 0; for (let i = 0; i < 7; i++) { const a = 0.05 + i * 0.045; palm.push(['cyl', [1.05, 0.34 - i * 0.025, 0.31 - i * 0.025, 7], [px + Math.sin(a) * 0.5, py + 0.5, 0], [0, 0, -a], i % 2 ? '#8f6b42' : '#9c774b']); px += Math.sin(a); py += Math.cos(a) * 0.98; }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; let d = 0.1, y = py + 0.1, e = -0.45; for (let k = 0; k < 4; k++) { const l = 0.8; palm.push(['box', [0.74 - k * 0.14, 0.05, l + 0.06], [px + Math.sin(a) * (d + (Math.cos(e) * l) / 2), y - (Math.sin(e) * l) / 2, Math.cos(a) * (d + (Math.cos(e) * l) / 2)], [e, a, 0], k % 2 ? '#3f9a3a' : '#348a34']); d += Math.cos(e) * l; y -= Math.sin(e) * l; e += 0.42; } } for (const a of [0, 2, 4]) palm.push(['sph', [0.34, 0.38, 0.34, 5], [px + Math.sin(a) * 0.3, py - 0.2, Math.cos(a) * 0.3], n0, '#7a9a3a']);
    const pts = []; for (let i = 0; i < (low ? 14 : 30); i++) { const k = i % 2 ? 1 : -1; pts.push(i % 3 ? [k * (7 + R() * 28), 0, 16.2 + R() * 4.8, R() * 6, 0.9 + R() * 0.45] : [k * (20.5 + R() * 8), 0, -6 + R() * 20, R() * 6, 0.95 + R() * 0.4]); } this.many('kelapa', palm, pts);
    // burung camar berputar di atas laut
    const cam = this.own(this.kit('camar', [['box', [0.8, 0.04, 0.22], [0.36, 0.08, 0], [0, 0, 0.3], '#ffffff'], ['box', [0.8, 0.04, 0.22], [-0.36, 0.08, 0], [0, 0, -0.3], '#ffffff'], ['sph', [0.2, 0.18, 0.6, 5], n0, n0, '#f2f2ee']])), gulls = [cam, ...Array.from({ length: 5 }, () => this.own(cam.clone('camar')))].map((m, i) => ({ m, a: i * 1.1, r: 9 + i * 2.4, y: 8.5 + (i % 3) * 1.3, v: 0.16 + (i % 3) * 0.04 }));
    this.anim.push((dt) => { for (const g of gulls) { g.a += g.v * dt; g.m.position.set(Math.sin(g.a) * g.r * 1.6, g.y + Math.sin(g.a * 3) * 0.6, 22 + Math.cos(g.a) * g.r * 0.6); g.m.rotation.set(0, g.a + PI / 2, 0.25); g.m.scaling.y = 1 + Math.sin(w * 7 + g.r) * 1.4; } });
  }
  rand(seed) { let r = seed; return () => ((r = (r * 16807) % 2147483647) / 2147483647); }

  crowd(T) {
    const s = this.scene, W = [1, 1, 1], K = [0.5, 0.3, 0.18];
    // tiap kelompok punya geometri sendiri (bukan clone): buffer thin instance menempel di geometri, kalau dibagi kelompok saling menimpa
    // dan saat ganti arena buffer yang masih dipakai ikut terbuang -> serpihan segitiga raksasa
    const person = (arms) => { const body = MeshBuilder.CreateCylinder('b', { height: 0.62, diameterBottom: 0.4, diameterTop: 0.3, tessellation: 6 }, s), sh = MeshBuilder.CreateSphere('s', { diameterX: 0.46, diameterY: 0.24, diameterZ: 0.26, segments: 3 }, s), hd = MeshBuilder.CreateSphere('k', { diameterX: 0.2, diameterY: 0.25, diameterZ: 0.22, segments: 4 }, s); body.position.y = 0.3; sh.position.y = 0.6; hd.position.y = 0.86;
      const ms = [paint(body, W), paint(sh, W), paint(hd, K)]; if (arms) for (const x of [-1, 1]) { const a = MeshBuilder.CreateCylinder('t', { height: 0.5, diameter: 0.08, tessellation: 5 }, s); a.position.set(x * 0.24, 0.8, 0.04); a.rotation.z = -x * 0.25; ms.push(paint(a, K)); }
      return Mesh.MergeMeshes(ms, true); };
    const mat = new StandardMaterial('penonton', s); mat.specularColor = Color3.Black(); mat.maxSimultaneousLights = 3; mat.emissiveColor = new Color3(0.05, 0.05, 0.07); const shirts = T.shirts.map((h) => C(h)); let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const seats = [], rows = this.low ? 4 : 7; const add = (x, y, z) => rnd() < RAMAI && seats.push([x + (rnd() - 0.5) * 0.16, y, z + (rnd() - 0.5) * 0.14]);
    for (let q = 0; q < rows; q++) { const x = X0 + 0.42 + q * 0.82, z = Z0 + 0.42 + q * 0.82, y = 0.35 + q * 0.42; for (let u = -6.2; u <= Z0 + q * 0.82; u += 0.62) { add(-x, y, u); add(x, y, u); } for (let u = -x + 0.4; u <= x - 0.4; u += 0.62) add(u, y, z); }
    const std = this.own(this.pbr('tribun', T.tribun, 0.9)), tb = [];
    for (let q = 0; q < rows; q++) { // undakan tribun: dua sisi gawang + seberang kamera
      const h = 0.35 + q * 0.42, z1 = Z0 + (q + 1) * 0.82, x = X0 + (q + 0.5) * 0.82; for (const sx of [-1, 1]) { const b = MeshBuilder.CreateBox('tribun', { width: 0.82, height: h, depth: z1 + 6.8 }, s); b.position.set(sx * x, h / 2, (z1 - 6.8) / 2); tb.push(b); }
      const c = MeshBuilder.CreateBox('tribun', { width: (X0 + q * 0.82) * 2, height: h, depth: 0.82 }, s); c.position.set(0, h / 2, Z0 + (q + 0.5) * 0.82); tb.push(c);
    }
    const trib = this.own(Mesh.MergeMeshes(tb, true)); trib.material = std; trib.isPickable = false; this.own(mat);
    // aksesori kepala: bentuk lokal orang (kepala di y 0.86, depan = +z)
    const GEAR = {
      kerudung: () => Mesh.MergeMeshes([MeshBuilder.CreateSphere('', { diameterX: 0.26, diameterY: 0.3, diameterZ: 0.27, segments: 4 }, s), MeshBuilder.CreateCylinder('', { height: 0.2, diameterTop: 0.22, diameterBottom: 0.44, tessellation: 7 }, s)].map((m, i) => { m.position.set(0, i ? 0.68 : 0.87, i ? -0.01 : -0.04); return m; }), true),
      peci: () => { const m = MeshBuilder.CreateCylinder('', { height: 0.09, diameter: 0.2, tessellation: 8 }, s); m.position.y = 0.97; return m; },
      caping: () => { const m = MeshBuilder.CreateCylinder('', { height: 0.14, diameterTop: 0.02, diameterBottom: 0.52, tessellation: 9 }, s); m.position.y = 1.0; return m; },
      topi: () => Mesh.MergeMeshes([MeshBuilder.CreateSphere('', { diameterX: 0.21, diameterY: 0.14, diameterZ: 0.23, segments: 4 }, s), MeshBuilder.CreateBox('', { width: 0.17, height: 0.015, depth: 0.13 }, s)].map((m, i) => { m.position.set(0, i ? 0.93 : 0.95, i ? 0.12 : 0); return m; }), true),
      kupluk: () => Mesh.MergeMeshes([MeshBuilder.CreateSphere('', { diameterX: 0.22, diameterY: 0.17, diameterZ: 0.24, segments: 4 }, s), MeshBuilder.CreateSphere('', { diameter: 0.07, segments: 3 }, s)].map((m, i) => { m.position.set(0, i ? 1.04 : 0.95, 0); return m; }), true),
      syal: () => { const m = MeshBuilder.CreateTorus('', { diameter: 0.26, thickness: 0.08, tessellation: 10 }, s); m.position.y = 0.72; return m; },
      kacamata: () => { const m = MeshBuilder.CreateBox('', { width: 0.2, height: 0.06, depth: 0.05 }, s); m.position.set(0, 0.89, 0.1); return m; },
      ban: () => { const m = MeshBuilder.CreateTorus('', { diameter: 0.5, thickness: 0.17, tessellation: 12 }, s); m.position.y = 0.34; return m; },
      balon: () => Mesh.MergeMeshes([MeshBuilder.CreateSphere('', { diameterX: 0.26, diameterY: 0.32, diameterZ: 0.26, segments: 5 }, s), MeshBuilder.CreateCylinder('', { height: 0.55, diameter: 0.012, tessellation: 3 }, s)].map((m, i) => { m.position.set(0.28, i ? 1.3 : 1.72, 0.05); return m; }), true),
    };
    const gm = new StandardMaterial('aksesori', s); gm.specularColor = Color3.Black(); gm.maxSimultaneousLights = 3; this.own(gm);
    const tpl = T.gear.map(([k, p, ...cols]) => { const m = GEAR[k](); m.bakeCurrentTransformIntoVertices(); const v = { p: m.getVerticesData(VertexBuffer.PositionKind), n: m.getVerticesData(VertexBuffer.NormalKind), i: m.getIndices() }; m.dispose(); return { k, p, v, cols: cols.map(C) }; });
    this.groups = Array.from({ length: 8 }, (_, i) => { const m = this.own(person(i % 2)); m.name = 'penonton' + i; m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; return { m, ph: rnd() * 6, sp: 5 + rnd() * 3, l: [], acc: tpl.map(() => []) }; });
    seats.forEach((p) => { const g = this.groups[Math.floor(rnd() * 8)]; g.l.push(p); let u = rnd(); for (let j = 0; j < tpl.length; j++) { if (u < tpl[j].p) { g.acc[j].push(g.l.length - 1); break; } u -= tpl[j].p; } });
    for (const g of this.groups) {
      const M = new Float32Array(g.l.length * 16), col = new Float32Array(g.l.length * 4);
      g.l.forEach(([x, y, z], i) => { const k = 0.9 + rnd() * 0.2; Matrix.Compose(new Vector3(k, k, k), Quaternion.RotationYawPitchRoll(Math.atan2(-x * 0.7, -z), 0, 0), new Vector3(x, y, z)).copyToArray(M, i * 16); const c = shirts[Math.floor(rnd() * shirts.length)], v = 0.75 + rnd() * 0.4; col.set([c.r * v + 0.05, c.g * v + 0.05, c.b * v + 0.05, 1], i * 4); });
      g.m.thinInstanceSetBuffer('matrix', M, 16, true); g.m.thinInstanceSetBuffer('color', col, 4, true);
      // aksesori: bentuknya dipanggang ke posisi tiap orang jadi satu mesh per kelompok (anak mesh kelompok supaya ikut melompat).
      // sengaja bukan thin instance: thin instance yang menempel di induk thin instance memunculkan serpihan segitiga di sebagian GPU.
      const P = [], N = [], I = [], CO = [], mx = new Matrix(), tv = new Vector3();
      tpl.forEach((t, j) => { for (const q of g.acc[j]) {
        Matrix.FromArrayToRef(M, q * 16, mx); const c = t.cols[Math.floor(rnd() * t.cols.length)], b = P.length / 3, { p, n, i } = t.v;
        for (let v = 0; v < p.length; v += 3) { Vector3.TransformCoordinatesFromFloatsToRef(p[v], p[v + 1], p[v + 2], mx, tv); P.push(tv.x, tv.y, tv.z); Vector3.TransformNormalFromFloatsToRef(n[v], n[v + 1], n[v + 2], mx, tv); tv.normalize(); N.push(tv.x, tv.y, tv.z); CO.push(c.r, c.g, c.b, 1); }
        for (const x of i) I.push(x + b);
      } });
      if (I.length) { const m = this.own(new Mesh('aksesori', s)), vd = new VertexData(); Object.assign(vd, { positions: P, normals: N, indices: I, colors: CO }); vd.applyToMesh(m); m.material = gm; m.isPickable = false; m.parent = g.m; }
    }
    // kilatan kamera penonton
    const fm = this.own(new StandardMaterial('blitz', s)); fm.disableLighting = true; fm.emissiveColor = new Color3(1, 1, 1); fm.fogEnabled = false; this.seats = seats; this.flash = Array.from({ length: 5 }, () => { const p = this.own(MeshBuilder.CreateSphere('blitz', { diameter: 0.16, segments: 4 }, s)); p.material = fm; p.setEnabled(false); return { p, t: Math.random() * 2 }; });
  }
  update(dt) {
    this.t += dt; this.hype += (0.25 - this.hype) * Math.min(1, dt * 0.45);
    for (const k of this.kain) { // gelombang pagar & jaring
      if (!k.g.length) { if (k.kotor) { k.kotor = false; k.m.updateVerticesData(VertexBuffer.PositionKind, k.base); } continue; }
      const p = k.base.slice(), [nx, ny, nz] = k.n; k.kotor = true; k.g = k.g.filter((q) => (q.t += dt) < 1.1);
      for (const q of k.g) { const e = Math.exp(-q.t * 3.6) * q.p; for (let i = 0; i < p.length; i += 3) { const d = Math.hypot(k.base[i] - q.x, k.base[i + 1] - q.y, k.base[i + 2] - q.z), a = Math.cos(q.t * 24 - d * 2.6) * e * Math.exp(-((d / q.r) ** 2) * 0.7); p[i] += nx * a; p[i + 1] += ny * a; p[i + 2] += nz * a; } } k.m.updateVerticesData(VertexBuffer.PositionKind, p);
    }
    for (const g of this.groups) { const a = Math.max(0, Math.sin(this.t * g.sp + g.ph)); g.m.position.y = a * Math.max(0, Math.min(1, this.hype) - 0.25) * 0.28; }
    for (const f of this.flash) { f.t -= dt * (0.5 + this.hype * 2.5); if (f.t < 0) { if (f.p.isEnabled()) { f.p.setEnabled(false); f.t = Math.random() * 2; } else { const q = this.seats[Math.floor(Math.random() * this.seats.length)]; f.p.position.set(q[0], q[1] + 0.95, q[2]); f.p.setEnabled(true); f.t = 0.09; } } }
    this.beams.forEach((b, i) => { b.rotation.x += Math.sin(this.t * 0.6 + i * 1.7) * 0.0006; });
    for (const f of this.anim) f(dt);
  }
}
const paint = (m, c) => { const col = c.r !== undefined ? [c.r, c.g, c.b] : c, n = m.getTotalVertices(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([...col, 1], i * 4); m.setVerticesData(VertexBuffer.ColorKind, a); return m; };
