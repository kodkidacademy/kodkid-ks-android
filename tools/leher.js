// Membuat model karakter tanpa leher: kepala melayang, terpisah dari badan. Dijalankan otomatis oleh npm run build.
// Sumbernya public/assets/chars-r (desain asli, TIDAK diubah), hasilnya public/assets/chars-t.
// Mengembalikan desain lama (dengan leher): ubah LEHER di shared/rig.js menjadi true lalu npm run build.
import fs from 'node:fs';
import { J, buildRig } from '../shared/rig.js';
import { CHARS } from '../shared/characters.js';
import { smooth } from '../shared/m3.js';

const CELAH = 0.02; // jarak bersih paling sedikit dari dagu ke kerah (meter). Kepala tetap di tinggi aslinya, dinaikkan hanya bila kurang dari ini
// warna tutup badan diambil dari baju di titik ini [x, z] relatif sendi kepala; bawaannya tepat di depan leher
const WARNA = { koruptor: [0.045, 0.05], pegawai: [0.045, 0.05], parkir: [0.12, 0], kades: [0.085, -0.02], menteri: [0.045, 0.05], presiden: [0.045, 0.05] };
const KPL = new Set([J.head, J.mouth, J.lids, J.hair]);

// Kulit kepala + leher + dada adalah satu selubung. Selubung itu disalin dua kali: satu untuk kepala, satu untuk badan. Di tiap salinan,
// bagian yang melewati permukaan batas dikerutkan ke tengah sehingga lubangnya tertutup membulat.
export function tanpaLeher(g, R, id) {
  const H = R.bindP[J.head], P = g.positions, [, ic, , vc] = g.ranges[0], hx = H[0], hy = H[1], hz = H[2];
  const berat = (M, W, k) => { let w = 0; for (let q = 0; q < 4; q++) if (KPL.has(M[k * 4 + q])) w += W[k * 4 + q]; return w; };
  // tinggi kerah di depan dan belakang, diukur dari baju di sekitar leher
  let dpn = -0.13, blk = -0.13; for (let k = vc; k < g.n; k++) { const x = P[k * 3] - hx, y = P[k * 3 + 1] - hy, z = P[k * 3 + 2] - hz; if (berat(g.mi, g.mw, k) > 0.3 || Math.abs(x) > 0.05 || Math.abs(z) > 0.12) continue; if (z > 0.02) dpn = Math.max(dpn, y); else if (z < -0.03) blk = Math.max(blk, y); }
  const yd = Math.min(-0.1, dpn), yb = Math.min(-0.075, blk), naik = Math.max(0, CELAH + Math.max(dpn, yd + 0.012) + 0.088);
  const bawah = (r, z) => -0.05 - 0.46 * z - 0.024 * (1 - Math.min(1, r / 0.06) ** 2); // dasar kepala: dari dagu naik ke tengkuk
  const atas = (r, z) => yb + (yd - yb) * smooth((z + 0.06) / 0.11) + 0.016 * (1 - Math.min(1, r / 0.075) ** 2); // puncak badan: setinggi kerah

  const [wx, wz] = WARNA[id] || [0, 0.06]; let uv = [0, 0], dk = 9; for (let k = g.ranges[1][2]; k < g.ranges[1][2] + g.ranges[1][3]; k++) { const d = Math.hypot(P[k * 3] - hx - wx, (P[k * 3 + 1] - hy - dpn) * 0.6, P[k * 3 + 2] - hz - wz); if (d < dk && berat(g.mi, g.mw, k) < 0.3) { dk = d; uv = [g.uvs[k * 2], g.uvs[k * 2 + 1]]; } }
  const V = []; for (let k = 0; k < vc; k++) V.push({ p: [P[k * 3] - hx, P[k * 3 + 1] - hy, P[k * 3 + 2] - hz], n: [...g.normals.subarray(k * 3, k * 3 + 3)], c: [...g.colors.subarray(k * 4, k * 4 + 4)], u: [...g.uvs.subarray(k * 2, k * 2 + 2)], w: bobot(g, k) });
  let T = []; for (let k = 0; k < ic; k += 3) T.push([g.indices[k], g.indices[k + 1], g.indices[k + 2]]);
  const daerah = (v) => { const r = Math.hypot(v.p[0], v.p[2]); return r < 0.13 && v.p[1] > -0.16 && v.p[1] < bawah(r, v.p[2]) + 0.014; }; // sekitar leher: segitiganya dirapatkan supaya tutupnya halus
  for (let it = 0; it < 2; it++) T = rapat(V, T, (a, b) => (daerah(a) || daerah(b)) && Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]) > 0.01);

  const KV = [], KT = [], kepala = new Map(), badan = new Map(), kain = new Map();
  const lebih = (v, kpl) => { const r = Math.hypot(v.p[0], v.p[2] - 0.006); return kpl ? (bawah(r, v.p[2]) - v.p[1]) / 0.03 : r > 0.2 || v.p[1] < -0.2 ? -1 : (v.p[1] - atas(r, v.p[2])) / 0.035; };
  const salin = (peta, i, kpl) => {
    if (peta.has(i)) return peta.get(i); const v = V[i], t = Math.max(0, Math.min(1, lebih(v, kpl))), p = v.p.slice(), w = new Map();
    if (t > 0) { const s = 1 - t; p[0] *= s; p[2] = 0.006 + (p[2] - 0.006) * s; const r = Math.hypot(p[0], p[2] - 0.006); p[1] = kpl ? bawah(r, p[2]) : atas(r, p[2]); }
    for (const [b, x] of v.w) { const k = kpl ? (KPL.has(b) ? b : J.head) : KPL.has(b) || b === J.neck ? J.chest : b, a = kpl && k !== J.head ? x * (1 - t) : x; w.set(k, (w.get(k) || 0) + a); if (a < x) w.set(J.head, (w.get(J.head) || 0) + x - a); }
    if (kpl) p[1] += naik; KV.push({ ...v, p, w, t, ...(peta === kain && { u: uv, c: [0.9, 0.9, 0.9, 1], kain: 1 }) }); peta.set(i, KV.length - 1); return KV.length - 1;
  };
  for (const t of T) {
    const dekat = t.every((i) => Math.hypot(V[i].p[0], V[i].p[2]) < 0.25 && V[i].p[1] > -0.3);
    if (dekat && t.some((i) => lebih(V[i], true) < 1)) KT.push(t.map((i) => salin(kepala, i, true)));
    if (!dekat || t.some((i) => lebih(V[i], false) < 1)) { const peta = t.every((i) => Math.hypot(V[i].p[0], V[i].p[2]) < (id === 'preman' || id === 'tentara' ? 0.17 : 0.135) && V[i].p[1] > -0.24) ? kain : badan; KT.push(t.map((i) => salin(peta, i, false))); } // kulit di dalam kerah menjadi kain
  }
  halus(KV, KT);

  // susun ulang: kulit baru di depan, bagian lain digeser
  const n0 = KV.length, geser = n0 - vc, n = g.n + geser, i0 = KT.length * 3, gi = i0 - ic, buat = (a, c) => { const b = new Float32Array(n * c); b.set(a.subarray(vc * c), n0 * c); return b; };
  const o = { ...g, n, naik, positions: buat(P, 3), normals: buat(g.normals, 3), colors: buat(g.colors, 4), uvs: buat(g.uvs, 2), mi: buat(g.mi, 4), mw: buat(g.mw, 4), indices: new Uint16Array(g.indices.length + gi) };
  KV.forEach((v, k) => { o.positions.set([v.p[0] + hx, v.p[1] + hy, v.p[2] + hz], k * 3); o.normals.set(v.n, k * 3); o.colors.set(v.c, k * 4); o.uvs.set(v.u, k * 2); tulis(o, k, v.w); });
  for (let k = n0; k < n; k++) { // baju, rambut, topi: ikut kepala sepenuhnya atau badan sepenuhnya
    const kpl = berat(o.mi, o.mw, k) > 0.5, w = new Map(); for (const [b, x] of bobot(o, k)) { const t = kpl ? (KPL.has(b) ? b : J.head) : KPL.has(b) || b === J.neck ? J.chest : b; w.set(t, (w.get(t) || 0) + x); } tulis(o, k, w); if (kpl) o.positions[k * 3 + 1] += naik;
  }
  KT.forEach((t, k) => o.indices.set(t, k * 3)); for (let k = ic; k < g.indices.length; k++) o.indices[k + gi] = g.indices[k] + geser;
  o.ranges = g.ranges.map(([a, b, c, d], k) => (k ? [a + gi, b, c + geser, d] : [0, i0, 0, n0]));
  return o;
}
const bobot = (g, k) => { const w = new Map(); for (let q = 0; q < 4; q++) { const x = g.mw[k * 4 + q]; if (x > 0) w.set(g.mi[k * 4 + q], (w.get(g.mi[k * 4 + q]) || 0) + x); } return w; };
const tulis = (o, k, w) => { const L = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = L.reduce((a, b) => a + b[1], 0) || 1; for (let q = 0; q < 4; q++) { o.mi[k * 4 + q] = L[q]?.[0] ?? 0; o.mw[k * 4 + q] = (L[q]?.[1] ?? 0) / s; } };
function rapat(V, T, perlu) { // belah sisi segitiga yang panjang; sisi bersama selalu dibelah di titik yang sama
  const M = new Map(), tengah = (a, b) => {
    const A = V[a], B = V[b]; if (!perlu(A, B)) return -1; const k = a < b ? a * 65536 + b : b * 65536 + a; if (M.has(k)) return M.get(k);
    const l = (x, y) => x.map((v, i) => (v + y[i]) / 2), n = l(A.n, B.n), d = Math.hypot(...n) || 1, w = new Map(); for (const S of [A.w, B.w]) for (const [j, x] of S) w.set(j, (w.get(j) || 0) + x / 2);
    V.push({ p: l(A.p, B.p), n: n.map((x) => x / d), c: l(A.c, B.c), u: l(A.u, B.u), w }); M.set(k, V.length - 1); return V.length - 1;
  }, H = [];
  for (const [a, b, c] of T) {
    const x = tengah(a, b), y = tengah(b, c), z = tengah(c, a), m = (x >= 0) + (y >= 0) + (z >= 0);
    if (!m) H.push([a, b, c]); else if (m === 3) H.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]);
    else { const [p, q, r, s, t] = m === 1 ? (x >= 0 ? [a, b, c, x] : y >= 0 ? [b, c, a, y] : [c, a, b, z]) : x < 0 ? [a, b, c, y, z] : y < 0 ? [b, c, a, z, x] : [c, a, b, x, y]; if (m === 1) H.push([p, s, r], [s, q, r]); else H.push([p, q, s], [p, s, t], [t, s, r]); }
  }
  return H;
}
function halus(V, T) { // normal baru untuk bagian yang dikerutkan, membaur dengan normal asli di tepinya
  const N = new Map(), kunci = (v) => `${v.p.map((x) => Math.round(x * 5000)).join()}|${v.w.has(J.head) || v.w.has(J.mouth) ? 1 : 0}`, K = V.map(kunci);
  for (const [a, b, c] of T) { const A = V[a].p, B = V[b].p, C = V[c].p, u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of [a, b, c]) { const m = N.get(K[i]) || [0, 0, 0]; m[0] += n[0]; m[1] += n[1]; m[2] += n[2]; N.set(K[i], m); } }
  let arah = 0; V.forEach((v, i) => { const m = N.get(K[i]); if (m && !v.t) arah += m[0] * v.n[0] + m[1] * v.n[1] + m[2] * v.n[2]; }); const s = arah < 0 ? -1 : 1; // urutan titik segitiga bisa searah atau berlawanan jarum jam
  V.forEach((v, i) => { if (!v.t && !v.kain) return; const m = N.get(K[i]), l = m && Math.hypot(...m); if (!l || v.t > 0.8) { v.n = [0, v.w.has(J.head) ? -1 : 1, 0]; return; } v.n = m.map((x) => (x / l) * s); });
}

const ASAL = new URL('../public/assets/chars-r/', import.meta.url), HASIL = new URL('../public/assets/chars-t/', import.meta.url);
function baca(id) {
  const b = fs.readFileSync(new URL(id + '.bin', ASAL)), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), h = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 0, 512))), { n } = h; let o = 512;
  const ambil = (T, c) => { const a = new T(ab, o, c); o += a.byteLength; o += (4 - (o % 4)) % 4; return a; }, f = (a, s) => Float32Array.from(a, (x) => x / s);
  const p = ambil(Int16Array, n * 3), nr = ambil(Int8Array, n * 3), c = ambil(Uint8Array, n), bi = ambil(Uint8Array, n * 4), bw = ambil(Uint8Array, n * 4), uv = ambil(Uint16Array, n * 2), idx = ambil(Uint16Array, h.i), colors = new Float32Array(n * 4); c.forEach((x, k) => colors.fill(x / 255, k * 4, k * 4 + 4));
  return { h, g: { n, ranges: h.ranges, positions: f(p, 12000), normals: f(nr, 127), colors, mi: Float32Array.from(bi), mw: f(bw, 255), uvs: f(uv, 65535), indices: idx } };
}
export function buatTanpaLeher() {
  fs.mkdirSync(HASIL, { recursive: true });
  for (const { id, body } of CHARS) {
    const { h, g } = baca(id), o = tanpaLeher(g, buildRig(body), id), kepala = Buffer.alloc(512, 32), B = [kepala], bulat = (T, a, s) => T.from(a, (x) => Math.round(x * s)), tambah = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); B.push(b); if (b.length % 4) B.push(Buffer.alloc(4 - (b.length % 4))); };
    const t = JSON.stringify({ ...h, n: o.n, i: o.indices.length, ranges: o.ranges, naik: +o.naik.toFixed(4) }); if (t.length > 512 || o.n > 65535) throw new Error('model ' + id + ' terlalu besar'); kepala.write(t);
    tambah(bulat(Int16Array, o.positions, 12000)); tambah(bulat(Int8Array, o.normals, 127)); tambah(bulat(Uint8Array, o.colors.filter((_, k) => k % 4 === 0), 255)); tambah(Uint8Array.from(o.mi)); tambah(bulat(Uint8Array, o.mw, 255)); tambah(bulat(Uint16Array, o.uvs, 65535)); tambah(Uint16Array.from(o.indices));
    fs.writeFileSync(new URL(id + '.bin', HASIL), Buffer.concat(B));
  }
  return CHARS.length;
}
