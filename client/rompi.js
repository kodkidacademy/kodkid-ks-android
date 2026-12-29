// Rompi tim: kulit tipis di atas baju asli, diambil dari permukaan badan atas lalu digembungkan sedikit. Memakai kerangka yang sama, jadi ikut semua gerakan.
import { Mesh, VertexData, PBRMaterial, DynamicTexture, Color3 } from './bjs.js';
import { J } from '../shared/rig.js';

const WARNA = ['#e2312d', '#1d5fd0'], BADAN = new Set([J.hips, J.spine, J.chest, J.belly, J.clavR, J.clavL]), TEBAL = 0.014;
const bahan = new Map();
function kain(scene, team, no) { // satu tekstur: separuh kiri = depan, separuh kanan = punggung
  const key = team + '-' + no; if (bahan.has(key)) return bahan.get(key);
  const t = new DynamicTexture('rompi' + key, { width: 1024, height: 512 }, scene, true), g = t.getContext(); g.fillStyle = WARNA[team]; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#fff'; g.fillRect(0, 462, 1024, 16); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [x, y, px] of [[256, 235, 150], [768, 225, 250]]) { g.font = `${px}px Lilita, Impact, sans-serif`; g.fillText(no, x, y); } t.update(true);
  const m = new PBRMaterial('rompi' + key, scene); m.metallic = 0; m.roughness = 0.85; m.specularIntensity = 0.35; m.albedoTexture = t; m.maxSimultaneousLights = 4; m.backFaceCulling = false; bahan.set(key, m); return m;
}
const geo = new Map();
function bentuk(id, g, R) {
  if (geo.has(id)) return geo.get(id);
  if (g.ranges[5]) { // model realistis: rompinya sudah ada di berkas model
    const [i0, ic, v0, vc] = g.ranges[5], S = (A, c) => A.slice(v0 * c, (v0 + vc) * c), v = { positions: S(g.positions, 3), normals: S(g.normals, 3), uvs: S(g.uvs, 2), matricesIndices: S(g.mi, 4), matricesWeights: S(g.mw, 4), indices: g.indices.slice(i0, i0 + ic).map((i) => i - v0) }; geo.set(id, v); return v;
  }
  const s = R.s, y0 = R.bindP[J.hips][1] + 0.015 * s, leher = R.bindP[J.neck], y1 = leher[1] + 0.02 * s, lebar = Math.abs(R.bindP[J.armR][0]) + 0.012 * s, P = g.positions, dalam = new Float32Array(g.n);
  for (let k = 0; k < g.n; k++) { // jarak ke tepi rompi: positif = tertutup. Segitiga di perbatasan dipotong tepat di nol supaya tepinya rapi
    let w = 0; for (let q = 0; q < 4; q++) if (BADAN.has(g.mi[k * 4 + q])) w += g.mw[k * 4 + q]; const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
    dalam[k] = Math.min((w - 0.3) * 0.2, y - y0, y1 - y, lebar - Math.abs(x) + Math.max(0, R.bindP[J.armR][1] - 0.15 * s - y) * 3, Math.max(leher[1] - 0.07 * s - y, Math.hypot(x, z - leher[2]) - 0.085 * s));
  }
  const N = new Float32Array(g.n * 3), I = g.indices, sama = new Map(), kunci = new Int32Array(g.n); // normal halus gabungan titik yang berimpit, supaya lapisan tidak robek di jahitan
  for (let k = 0; k < g.n; k++) { const q = `${Math.round(P[k * 3] * 500)},${Math.round(P[k * 3 + 1] * 500)},${Math.round(P[k * 3 + 2] * 500)}`; if (!sama.has(q)) sama.set(q, k); const a = (kunci[k] = sama.get(q)); for (let c = 0; c < 3; c++) N[a * 3 + c] += g.normals[k * 3 + c]; }
  const pos = [], nor = [], uv = [], mi = [], mw = [], idx = [], peta = new Map();
  const titik = (a, b, sisi) => { // titik a, atau titik potong antara a (dalam) dan b (luar)
    const q = a + '_' + b + '_' + sisi; if (peta.has(q)) return peta.get(q); const t = a === b ? 0 : dalam[a] / (dalam[a] - dalam[b]), p = [0, 1, 2].map((c) => P[a * 3 + c] + (P[b * 3 + c] - P[a * 3 + c]) * t), n = [0, 1, 2].map((c) => { const u = kunci[a] * 3 + c, v = kunci[b] * 3 + c; return N[u] + (N[v] - N[u]) * t; }), l = Math.hypot(...n) || 1, i = pos.length / 3, u = Math.max(-0.24, Math.min(0.24, (p[0] / (0.21 * s)) * 0.24)), w = t > 0.5 ? b : a;
    for (let c = 0; c < 3; c++) { pos.push(p[c] + (n[c] / l) * TEBAL); nor.push(n[c] / l); } uv.push(sisi ? 0.75 + u : 0.25 - u, (p[1] - y0) / (y1 - y0)); for (let c = 0; c < 4; c++) { mi.push(g.mi[w * 4 + c]); mw.push(g.mw[w * 4 + c]); } peta.set(q, i); return i;
  };
  const akhir = g.ranges[3] ? g.ranges[3][0] : I.length; // bagian ke-4 hanya tulisan tempel
  for (let i = 0; i < akhir; i += 3) {
    const t = [I[i], I[i + 1], I[i + 2]]; if (!t.some((k) => dalam[k] > 0)) continue; const sisi = t.reduce((a, k) => a + g.normals[k * 3 + 2], 0) < 0 ? 1 : 0, poli = [];
    t.forEach((a, k) => { const b = t[(k + 1) % 3], A = dalam[a] > 0, B = dalam[b] > 0; if (A) poli.push(titik(a, a, sisi)); if (A !== B) poli.push(A ? titik(a, b, sisi) : titik(b, a, sisi)); });
    for (let k = 1; k < poli.length - 1; k++) idx.push(poli[0], poli[k], poli[k + 1]);
  }
  const v = { positions: pos, normals: nor, uvs: uv, matricesIndices: mi, matricesWeights: mw, indices: idx }; geo.set(id, v); return v;
}
export function rompi(scene, body, g, team, no) {
  const m = new Mesh('rompi', scene); Object.assign(new VertexData(), bentuk(body.id, g, body.rig)).applyToMesh(m); m.numBoneInfluencers = 4; m.skeleton = body.skel; m.parent = body.mesh; m.material = kain(scene, team, String(no)); m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.receiveShadows = true; return m; // dibuang otomatis bersama badan
}
