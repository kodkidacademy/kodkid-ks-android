// Menghaluskan model karakter tanpa mengubah bentuknya: node tools/haluskan.js <folder asal> <folder hasil> [id ...]
// Selalu jalankan dari model ASLI (git show d25e9b7:public/assets/chars/...), jangan dari hasil yang sudah dihaluskan.
// Butuh meshoptimizer (npm i --no-save meshoptimizer).
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { J, ARM_BIND, buildRig } from '../shared/rig.js'; import { CHAR } from '../shared/characters.js';
const rq = createRequire(process.env.MODUL ? process.env.MODUL + '/x.js' : import.meta.url), { MeshoptSimplifier: MS } = rq('meshoptimizer'); await MS.ready;
const [, , ASAL, HASIL, ...pilih] = process.argv;

function baca(f) {
  const b = fs.readFileSync(f), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), h = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 0, 256))); let o = 256;
  const take = (T, c) => { const a = new T(ab, o, c); o += a.byteLength; o += (4 - (o % 4)) % 4; return a; }, n = h.n;
  return { h, n, p: take(Int16Array, n * 3), nr: take(Int8Array, n * 3), c: take(Uint8Array, n * 3), bi: take(Uint8Array, n * 4), bw: take(Uint8Array, n * 4), uv: take(Uint16Array, n * 2), idx: take(Uint16Array, h.i) };
}
const KEPALA = new Set([J.head, J.mouth, J.lids, J.hair]);

// Motif garis tipis dilukis ulang karena di model asli pecah. Tiap aturan memilih satu bagian (k = kotak batas di pose bind),
// dasar = warna alas, garis = [[warna, jarak bertanda (meter, positif = di dalam garis)]], jaga = warna yang tidak disentuh
const ulang = (x, jarak, lebar) => lebar / 2 - Math.abs((((x % jarak) + jarak) % jarak) - jarak / 2);
const HANDUK = (dasar, garis) => ({ bagian: (k, r) => r === 1 && k.lebar[0] < 0.075 && k.lebar[1] > 0.17 && k.lebar[1] < 0.24 && k.lo[2] > 0, dasar, garis: (k) => [[garis, (p) => ulang(p[1] - k.lo[1], 0.052, 0.02)]], halus: 1 });
const lengan = (k) => (k.lo[0] + k.hi[0] > 0 ? 1 : -1), poros = (k, p) => { const s = lengan(k), a = [s * 0.155, k.hi[1] - 0.05], d = [s * Math.sin(ARM_BIND), -Math.cos(ARM_BIND)]; return [(p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1], (p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0], p[2]]; };
const HITAM = [6, 6, 8], PUTIH = [244, 244, 240], MERAH = [214, 40, 40], TEBAL = 0.008;
const LUKIS = {
  kost: [HANDUK([96, 176, 214], PUTIH)], gorengan: [HANDUK([214, 86, 58], PUTIH)], bakso: [HANDUK([240, 240, 234], [44, 92, 178])], ketoprak: [HANDUK([236, 228, 208], [122, 72, 44]),
    { bagian: (k, r) => r === 1 && k.lebar[1] > 0.1 && k.lebar[1] < 0.18 && k.lebar[0] > 0.36, dasar: [132, 36, 40], garis: () => [[[238, 230, 210], (p) => Math.max(ulang(p[1], 0.036, 0.012), ulang(Math.atan2(p[0], p[2]) * 0.18, 0.0471, 0.012))]], halus: 2 }],
  gojek: [{ bagian: (k, r) => r === 1 && k.lebar[0] > 0.45 && k.hi[1] > 1.3, dasar: [22, 168, 58], garis: (k) => [[PUTIH, (p) => 0.013 - Math.abs(p[1] - k.hi[1] + 0.235)], [[14, 14, 16], (p) => p[1] - k.hi[1] + 0.222]], halus: 1 },
    { bagian: (k, r) => r === 1 && k.lebar[0] > 0.4 && k.lebar[0] < 0.6 && k.lebar[1] > 0.35 && k.lebar[1] < 0.55 && Math.abs(k.lo[0] + k.hi[0]) > 0.3, dasar: [22, 168, 58], garis: (k) => [[PUTIH, (p) => 0.015 - Math.abs(poros(k, p)[0] - 0.2)]], halus: 1 }],
};

function haluskan(m, id) {
  // 1. satukan titik yang berimpit per bagian bahan
  const V = [], peta = new Map(), T = []; // V: {p, n, c, w: Map, uv, r}
  m.h.ranges.forEach(([i0, ic], r) => { for (let i = i0; i < i0 + ic; i += 3) { const t = [0, 1, 2].map((k) => { const v = m.idx[i + k], q = r + '|' + m.p[v * 3] + ',' + m.p[v * 3 + 1] + ',' + m.p[v * 3 + 2] + (r === 3 ? '|' + v : ''); let u = peta.get(q);
    if (u === undefined) { u = V.length; peta.set(q, u); const w = new Map(); let s = 0; for (let k = 0; k < 4; k++) s += m.bw[v * 4 + k]; for (let k = 0; k < 4; k++) if (m.bw[v * 4 + k]) w.set(m.bi[v * 4 + k], (w.get(m.bi[v * 4 + k]) || 0) + m.bw[v * 4 + k] / (s || 1));
      V.push({ p: [0, 1, 2].map((k) => m.p[v * 3 + k] / 12000), n: [0, 1, 2].map((k) => m.nr[v * 3 + k] / 127), c: [0, 1, 2].map((k) => m.c[v * 3 + k] / 255), w, uv: [m.uv[v * 2], m.uv[v * 2 + 1]], r }); }
    return u; }); if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) T.push([...t, r]); } });
  let N = V.length; const tt = V.map(() => new Set()), sisi = new Map(), par = V.map((_, i) => i), cari = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (const [a, b, c] of T) for (const [x, y] of [[a, b], [b, c], [c, a]]) { tt[x].add(y); tt[y].add(x); par[cari(x)] = cari(y); const k = x < y ? x * 65536 + y : y * 65536 + x; sisi.set(k, (sisi.get(k) || 0) + 1); }
  const tepi = V.map(() => []); for (const [k, n] of sisi) if (n === 1) { const a = Math.floor(k / 65536), b = k % 65536; tepi[a].push(b); tepi[b].push(a); }
  const besar = new Map(); for (const [a] of T) besar.set(cari(a), (besar.get(cari(a)) || 0) + 1); const tet = tt.map((s) => [...s]), uk = V.map((_, i) => besar.get(cari(i)) || 0);
  const kep = V.map((v) => { let s = 0; for (const [b, w] of v.w) if (KEPALA.has(b)) s += w; return s; }), gigi = V.map((v) => (v.w.get(J.mouth) || 0) + (v.w.get(J.lids) || 0));
  const jari = V.map((v) => ['handR', 'handL', 'fingR', 'fingL'].reduce((s, b) => s + (v.w.get(J[b]) || 0), 0));

  // 2. bentuk: Taubin (tidak menyusut). Tepi terbuka dihaluskan sepanjang garis tepinya sendiri
  const P0 = V.map((v) => v.p), kuat = V.map((v, i) => (v.r === 3 || uk[i] < 420 ? 0 : gigi[i] > 0.1 ? 0.12 : kep[i] > 0.4 ? (v.r === 0 ? 0.3 : 0.55) : jari[i] > 0.5 ? 0.35 : 1)); let P = P0.map((p) => p.slice());
  const langkah = (lam) => { P = P.map((p, i) => { const k = kuat[i]; if (!k) return p; const e = tepi[i], q = e.length === 2 ? e : e.length ? null : tet[i]; if (!q || !q.length) return p; const a = [0, 0, 0]; for (const j of q) for (let c = 0; c < 3; c++) a[c] += P[j][c] / q.length; const l = lam * k * (e.length ? 0.95 : 1); return [0, 1, 2].map((c) => p[c] + (a[c] - p[c]) * l); }); };
  for (let i = 0; i < 14; i++) { langkah(0.55); langkah(-0.57); }
  for (let i = 0; i < 26; i++) for (const lam of [0.5, -0.52]) { const Q = P.map((p, a) => { const e = tepi[a]; if (e.length !== 2 || !kuat[a] || (kep[a] > 0.5 && V[a].r === 0)) return p; return [0, 1, 2].map((c) => p[c] + ((P[e[0]][c] + P[e[1]][c]) / 2 - p[c]) * lam); }); P = Q; }
  // bagian kecil & tulisan ikut bergeser bersama permukaan di bawahnya
  const besarI = V.map((_, i) => i).filter((i) => kuat[i] === 1), kisi = new Map(), G = 0.03, gk = (p) => p.map((x) => Math.floor(x / G)).join(); for (const i of besarI) { const q = gk(P0[i]); if (!kisi.has(q)) kisi.set(q, []); kisi.get(q).push(i); }
  const geser = (p) => { const c = p.map((x) => Math.floor(x / G)); let s = 0; const d = [0, 0, 0]; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const j of kisi.get([c[0] + x, c[1] + y, c[2] + z].join()) || []) { const w = 1 / (1e-5 + (P0[j][0] - p[0]) ** 2 + (P0[j][1] - p[1]) ** 2 + (P0[j][2] - p[2]) ** 2) ** 2; s += w; for (let k = 0; k < 3; k++) d[k] += (P[j][k] - P0[j][k]) * w; } return s ? d.map((x) => x / s) : d; };
  const grup = new Map(), GS = new Map(); V.forEach((v, i) => { if (kuat[i] || kep[i] > 0.4) return; const g = cari(i); if (!grup.has(g)) grup.set(g, []); grup.get(g).push(i); });
  for (const l of grup.values()) { const d = [0, 0, 0]; for (const i of l) { const g = geser(P0[i]); GS.set(i, g); for (let k = 0; k < 3; k++) d[k] += g[k] / l.length; } const teks = V[l[0]].r === 3; for (const i of l) { let e = d; if (teks) { e = [0, 0, 0]; let s = 0; for (const j of l) { const w = Math.exp(-((P0[i][0] - P0[j][0]) ** 2 + (P0[i][1] - P0[j][1]) ** 2) / 0.0018); s += w; const g = GS.get(j); for (let k = 0; k < 3; k++) e[k] += g[k] * w; } e = e.map((x, k) => x / s + V[i].n[k] * 0.0025); } P[i] = P0[i].map((x, k) => x + e[k]); } }

  const luar = V.map((_, i) => i).filter((i) => V[i].r !== 3), GT = 0.02, kt = new Map(), kk = (p) => p.map((x) => Math.floor(x / GT)).join(); for (const j of luar) { const q = kk(P[j]); if (!kt.has(q)) kt.set(q, []); kt.get(q).push(j); }
  for (const [g, l] of grup) { if (V[l[0]].r !== 3) continue; const naik = new Map(); for (const i of l) { const n = V[i].n; let d = 0; for (let s = -2; s <= 2; s++) { const c = P[i].map((x, k) => Math.floor((x + n[k] * s * GT) / GT)); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const j of kt.get([c[0] + x, c[1] + y, c[2] + z].join()) || []) { const e = [0, 1, 2].map((k) => P[j][k] - P[i][k]), h = e[0] * n[0] + e[1] * n[1] + e[2] * n[2]; if (h > d && h < (id === 'parkir' ? 0.045 : id === 'gorengan' ? 0.003 : 0.012) && Math.hypot(...e) ** 2 - h * h < 0.012 ** 2) d = h; } } naik.set(i, d); }
    const geser2 = l.map((i) => { let s = 0, a = 0; for (const j of l) { const w = Math.exp(-((P[i][0] - P[j][0]) ** 2 + (P[i][1] - P[j][1]) ** 2) / 0.0008); s += w; a += naik.get(j) * w; } return Math.max(a / s, naik.get(i) * 0.9); }); l.forEach((i, k) => { P[i] = P[i].map((x, c) => x + V[i].n[c] * (geser2[k] + 0.001)); }); }

  // 3. bobot tulang dibaurkan supaya lipatan (ketiak, selangkangan, siku) meregang rata
  let W = V.map((v) => v.w); for (let it = 0; it < 5; it++) W = W.map((w, i) => { if (!kuat[i] || kep[i] > 0.05 || jari[i] > 0.3) return w; const o = new Map(); for (const [b, x] of w) o.set(b, x * 0.5); for (const j of tet[i]) for (const [b, x] of W[j]) o.set(b, (o.get(b) || 0) + (x * 0.5) / tet[i].length); return o; });

  // 4. warna: pisahkan jenis warna (label) dari gelap-terang, haluskan batasnya, lalu potong segitiga tepat di garis batas
  const lin = (c) => c.map((x) => x * x), sum = (c) => c[0] + c[1] + c[2] + 0.02, lab = [], ids = new Int32Array(N);
  const lerp = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t), lerp3 = (a, b) => a.map((x, k) => (x + b[k]) / 2), beda = (a, b) => { const A = sum(a), B = sum(b), ch = Math.abs(a[0] / A - b[0] / B) + Math.abs(a[1] / A - b[1] / B) + Math.abs(a[2] / A - b[2] / B), l = Math.abs(Math.log(A / B)); return ch * 2.2 * Math.min(1, Math.max(A, B) * 2.5) + Math.max(0, l - (ch < 0.12 ? 1.25 : 0.5)) * 0.6; };
  const hist = new Map(); V.forEach((v, i) => { const q = v.c.map((x) => Math.round(x * 31)).join(); if (!hist.has(q)) hist.set(q, { c: lin(v.c), n: 0, l: [] }); const h = hist.get(q); h.n++; h.l.push(i); });
  for (const h of [...hist.values()].sort((a, b) => b.n - a.n)) { let bs = 0.42, bi = -1; lab.forEach((L, k) => { const d = beda(h.c, L.c); if (d < bs) { bs = d; bi = k; } }); if (bi < 0) { bi = lab.length; lab.push({ c: h.c }); } for (const i of h.l) ids[i] = bi; }
  // dua label yang batasnya landai (bayangan, rona pipi) sebenarnya satu warna: gabungkan supaya tidak terpotong tajam
  if (id !== 'tentara') { const pas = new Map(); for (let i = 0; i < N; i++) if (V[i].r !== 3) for (const j of tet[i]) if (i < j && ids[i] !== ids[j]) { const [a, b] = ids[i] < ids[j] ? [ids[i], ids[j]] : [ids[j], ids[i]], q = a + '_' + b, u = lin(V[i].c), v = lin(V[j].c); if (!pas.has(q)) pas.set(q, { a, b, s: 0, n: 0 }); const e = pas.get(q); e.s += Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); e.n++; }
    const induk = lab.map((_, i) => i), akar = (x) => { while (induk[x] !== x) x = induk[x]; return x; }; for (const { a, b, s, n } of pas.values()) { const D = Math.hypot(...lab[a].c.map((x, k) => x - lab[b].c[k])); if (n > 8 && s / n < 0.5 * D && beda(lab[a].c, lab[b].c) < 0.95) { const x = akar(a), y = akar(b); induk[Math.max(x, y)] = Math.min(x, y); } } for (let i = 0; i < N; i++) ids[i] = akar(ids[i]); }
  let F = V.map((_, i) => new Map([[ids[i], 1]])); const it4 = V.map((_, i) => (kep[i] > 0.4 && V[i].r === 0 ? 1 : 2));
  for (let it = 0; it < 2; it++) F = F.map((f, i) => { if (it >= it4[i] || V[i].r === 3 || uk[i] < 420) return f; const o = new Map(); for (const [l, x] of f) o.set(l, x * 0.62); for (const j of tet[i]) for (const [l, x] of F[j]) o.set(l, (o.get(l) || 0) + (x * 0.38) / tet[i].length); return o; });
  const L = F.map((f) => { let b = -1, k = 0; for (const [l, x] of f) if (x > b) { b = x; k = l; } return k; });
  // rata-rata warna dari tetangga berlabel sama -> bercak hilang, bayangan lembut tetap
  let C = V.map((v, i) => { if (ids[i] === L[i]) return lin(v.c); const s = [0, 0, 0]; let n = 0; for (const j of tet[i]) if (ids[j] === L[i]) { const c = lin(V[j].c); for (let k = 0; k < 3; k++) s[k] += c[k]; n++; } return n ? s.map((x) => x / n) : lab[L[i]].c.slice(); });
  for (let it = 0; it < 10; it++) C = C.map((c, i) => { if (V[i].r === 3 || uk[i] < 420 || (kep[i] > 0.4 && V[i].r === 0 && it > 1)) return c; const s = c.map((x) => x); let n = 1; for (const j of tet[i]) if (L[j] === L[i]) { for (let k = 0; k < 3; k++) s[k] += C[j][k]; n++; } return s.map((x) => x / n); });

  // 5. normal baru dari bentuk yang sudah halus
  const NR = V.map(() => [0, 0, 0]); for (const [a, b, c] of T) { const u = [0, 1, 2].map((k) => P[b][k] - P[a][k]), v = [0, 1, 2].map((k) => P[c][k] - P[a][k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of [a, b, c]) for (let k = 0; k < 3; k++) NR[i][k] += n[k]; }
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }; let tanda = 0; V.forEach((v, i) => { const n = unit(NR[i]); tanda += Math.sign(n[0] * v.n[0] + n[1] * v.n[1] + n[2] * v.n[2]); }); const sg = tanda < 0 ? -1 : 1;
  let NN = V.map((v, i) => { const n = unit(NR[i]).map((x) => x * sg); return !kuat[i] || n[0] * v.n[0] + n[1] * v.n[1] + n[2] * v.n[2] < 0.35 ? v.n : n; });
  for (let it = 0; it < 2; it++) NN = NN.map((n, i) => { if (!kuat[i] || kep[i] > 0.4) return n; const s = n.slice(); for (const j of tet[i]) if (NN[j][0] * n[0] + NN[j][1] * n[1] + NN[j][2] * n[2] > 0.6) for (let k = 0; k < 3; k++) s[k] += NN[j][k] * 0.5; return unit(s); });

  // tutup lubang di pangkal lengan (baju & lengan adalah permukaan terpisah yang terbuka), supaya ketiak tidak tembus pandang saat tangan diangkat
  { const R = buildRig(CHAR[id].body), arah = new Map(), balik = new Set(); for (const [a, b, c, r] of T) if (r !== 3) for (const [x, y] of [[a, b], [b, c], [c, a]]) balik.add(x + '_' + y); for (const q of balik) { const [x, y] = q.split('_').map(Number); if (!balik.has(y + '_' + x)) { if (!arah.has(x)) arah.set(x, []); arah.get(x).push(y); } }
    const bahu = [R.bindP[J.armR], R.bindP[J.armL]]; for (const mulai of [...arah.keys()]) while (arah.get(mulai)?.length) { const l = [mulai]; let x = arah.get(mulai).pop(); while (x !== undefined && x !== mulai && l.length < 400) { l.push(x); x = arah.get(x)?.pop(); } if (x !== mulai || l.length < 6) continue;
      const o = [0, 1, 2].map((k) => l.reduce((s, i) => s + P[i][k], 0) / l.length); if (!bahu.some((b) => Math.hypot(b[0] - o[0], b[1] - o[1], b[2] - o[2]) < 0.17 * R.s)) continue;
      const n = [0, 0, 0]; l.forEach((i, k) => { const p = P[l[(k + 1) % l.length]], q = P[i], u = p.map((v, c) => v - o[c]), v = q.map((w, c) => w - o[c]); n[0] += u[1] * v[2] - u[2] * v[1]; n[1] += u[2] * v[0] - u[0] * v[2]; n[2] += u[0] * v[1] - u[1] * v[0]; });
      const w = new Map(); for (const i of l) for (const [b, v] of W[i]) w.set(b, (w.get(b) || 0) + v / l.length); const hit = new Map(); for (const i of l) hit.set(L[i], (hit.get(L[i]) || 0) + 1); const lb = [...hit].sort((a, b) => b[1] - a[1])[0][0], sama = l.filter((i) => L[i] === lb), c = [0, 1, 2].map((k) => sama.reduce((s, i) => s + C[i][k], 0) / sama.length), nn = unit(n).map((v) => v * sg), z = V.length;
      V.push({ ...V[l[0]], w }); P.push(o.map((v, k) => v + nn[k] * 0.012)); P0.push(o); NN.push(nn); C.push(c); W.push(w); F.push(new Map([[lb, 1]])); L.push(lb); tet.push(l.slice(0, 6)); par.push(par[l[0]]); for (let k = 0; k < l.length; k++) T.push([l[(k + 1) % l.length], l[k], z, V[l[0]].r]); } }

  // lukis ulang motif: sisi segitiga di dekat garis dibelah dulu, lalu garisnya dipotong tepat di langkah 6
  for (const atur of LUKIS[id] || []) {
    const kotak = new Map(); for (let i = 0; i < V.length; i++) if (V[i].r !== 3) { const g = cari(i); if (!kotak.has(g)) kotak.set(g, { lo: [9, 9, 9], hi: [-9, -9, -9], r: V[i].r }); const k = kotak.get(g); for (let c = 0; c < 3; c++) { k.lo[c] = Math.min(k.lo[c], P0[i][c]); k.hi[c] = Math.max(k.hi[c], P0[i][c]); } }
    for (const [g, k] of kotak) { k.lebar = k.hi.map((x, c) => x - k.lo[c]); if (!atur.bagian(k, k.r)) continue; const garis = atur.garis(k), alas = lab.length; lab.push({ c: lin(atur.dasar.map((x) => x / 255)) }); for (const [w] of garis) lab.push({ c: lin(w.map((x) => x / 255)) });
      const milik = (i) => cari(i) === g, D = lin(atur.dasar.map((x) => x / 255)), merah = (c) => c[0] > 3 * c[2] && c[0] > 0.1, hitam = (c) => sum(c) < 0.14, terang = []; for (let i = 0; i < N; i++) if (milik(i) && atur.jaga) { const c = lin(V[i].c); if (Math.min(...c) > 0.3) terang.push(P0[i]); }
      const kena = V.map((v, i) => { if (!milik(i)) return false; if (!atur.jaga) return true; const c = lin(v.c); if (merah(c)) return true; if (!hitam(c)) return false; return !terang.some((q) => Math.hypot(q[0] - P0[i][0], q[1] - P0[i][1], q[2] - P0[i][2]) < 0.014) && !tet[i].some((j) => { const e = lin(V[j].c); return e[2] > 2 * e[0] && e[2] > 0.05; }); });
      const f = (p) => garis.map(([, q]) => q(p));
      for (let it = 0; it < atur.halus + 1; it++) { // belah sisi yang dekat garis (selalu cocok di kedua sisi, tidak ada celah)
        const baru = new Map(), n0 = T.length; const tengah = (a, b) => { if (!kena[a] || !kena[b]) return -1; const [x, y] = a < b ? [a, b] : [b, a], q = x + '_' + y; if (baru.has(q)) return baru.get(q); const e = Math.hypot(P0[x][0] - P0[y][0], P0[x][1] - P0[y][1], P0[x][2] - P0[y][2]), mp = lerp3(P0[x], P0[y]); let r = -1;
          const fx = f(P0[x]), fy = f(P0[y]), bagi = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].map((t) => [t, f(lerp(P0[x], P0[y], t))]); if (e > 0.0035 && bagi.some(([t, g]) => fx.some((u, k) => { const w = u + (fy[k] - u) * t; return (w > 0) !== (g[k] > 0) && Math.abs(w - g[k]) > 0.0012; }))) { r = V.length; V.push({ ...V[x], w: V[x].w }); P.push(lerp3(P[x], P[y])); P0.push(mp); NN.push(unit(lerp3(NN[x], NN[y]))); C.push(lerp3(C[x], C[y])); W.push(new Map([...W[x]].map(([b, v]) => [b, v / 2]))); for (const [b, v] of W[y]) W[r].set(b, (W[r].get(b) || 0) + v / 2); F.push(new Map(F[x])); L.push(L[x]); tet.push([x, y]); par.push(par[x]); kena.push(true); } baru.set(q, r); return r; };
        for (let t = 0; t < n0; t++) { const [a, b, c, r] = T[t]; const ab = tengah(a, b), bc = tengah(b, c), ca = tengah(c, a), k = (ab >= 0) + (bc >= 0) + (ca >= 0); if (!k) continue; const out = [];
          if (k === 3) out.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); else { const v = [a, b, c], mm = [ab, bc, ca]; if (k === 1) { const s = mm.findIndex((x) => x >= 0), i = v[s], j = v[(s + 1) % 3], o = v[(s + 2) % 3]; out.push([i, mm[s], o], [mm[s], j, o]); } else { const s = mm.findIndex((x) => x < 0), i = v[s], j = v[(s + 1) % 3], o = v[(s + 2) % 3], m1 = mm[(s + 1) % 3], m2 = mm[(s + 2) % 3]; out.push([i, j, m1], [i, m1, m2], [m2, m1, o]); } }
          T[t] = [...out[0], r]; for (const o of out.slice(1)) T.push([...o, r]); } }
      for (let i = 0; i < V.length; i++) if (kena[i]) { const d = f(P0[i]); let b = -9, s = 0; d.forEach((x, k) => { if (x > b) { b = x; s = k; } }); const K = 20; L[i] = b > 0 ? alas + 1 + s : alas; F[i] = new Map([[alas, 0.5 - b * K]]); d.forEach((x, k) => F[i].set(alas + 1 + k, 0.5 + x * K)); const g = Math.min(1.05, Math.max(0.55, sum(C[i]) / sum(D))); C[i] = (b > 0 ? lab[alas + 1 + s].c : D).map((x) => x * (hitam(C[i]) || b > 0 ? 1 : atur.jaga ? g : 1)); }
    } }

  // 6. rakit: titik per label, potong di batas warna
  const O = [], op = new Map(), OT = [[], [], [], []];
  const buat = (q, f) => { let i = op.get(q); if (i === undefined) { i = O.length; O.push(f()); op.set(q, i); } return i; };
  const warna = (i, l) => { if (L[i] === l) return C[i]; const s = [0, 0, 0]; let n = 0; for (const j of tet[i]) if (L[j] === l) { for (let k = 0; k < 3; k++) s[k] += C[j][k]; n++; } return n ? s.map((x) => x / n) : lab[l].c; };
  const titik = (i) => buat(i + '', () => ({ p: P[i], n: NN[i], c: C[i], w: W[i], uv: V[i].uv }));
  const camp = (A, B, t) => { const o = new Map(); for (const [b, x] of A) o.set(b, x * (1 - t)); for (const [b, x] of B) o.set(b, (o.get(b) || 0) + x * t); return o; };
  const potong = (a, b, l) => { const [x, y] = a < b ? [a, b] : [b, a], g = (i) => (F[i].get(L[x]) || 0) - (F[i].get(L[y]) || 0), gx = g(x), gy = g(y), t = Math.max(0.04, Math.min(0.96, gx - gy > 1e-6 ? gx / (gx - gy) : 0.5)); return buat(x + '-' + y + '-' + l, () => ({ p: lerp(P[x], P[y], t), n: unit(lerp(NN[x], NN[y], t)), c: warna(L[x] === l ? x : y, l), w: camp(W[x], W[y], t), uv: V[x].uv })); };
  for (const [a, b, c, r] of T) { const t = [a, b, c], l = t.map((i) => L[i]);
    if (r === 3 || (l[0] === l[1] && l[1] === l[2])) { OT[r].push(titik(a), titik(b), titik(c)); continue; }
    if (l[0] !== l[1] && l[1] !== l[2] && l[0] !== l[2]) { const pusat = (x) => buat(t.join('+') + '/' + x, () => ({ p: [0, 1, 2].map((k) => (P[a][k] + P[b][k] + P[c][k]) / 3), n: unit([0, 1, 2].map((k) => NN[a][k] + NN[b][k] + NN[c][k])), c: warna(t[l.indexOf(x)], x), w: camp(camp(W[a], W[b], 0.5), W[c], 1 / 3), uv: V[a].uv }));
      for (let k = 0; k < 3; k++) { const i = t[k], n = t[(k + 1) % 3], q = t[(k + 2) % 3], x = l[k], m1 = potong(i, n, x), m2 = potong(q, i, x), z = pusat(x); OT[r].push(titik(i), m1, z, titik(i), z, m2); } continue; }
    const k = l[1] === l[2] ? 0 : l[0] === l[2] ? 1 : 2, i = t[k], n = t[(k + 1) % 3], q = t[(k + 2) % 3], x = l[k], y = L[n]; OT[r].push(titik(i), potong(i, n, x), potong(q, i, x)); const m1 = potong(i, n, y), m2 = potong(q, i, y); OT[r].push(m1, titik(n), titik(q), m1, titik(q), m2);
  }
  return { O, OT, nlab: lab.length };
}

const BATAS = 11500 * 3; // segitiga terbanyak per bahan
function sederhanakan(O, tri, target, galat) {
  if (tri.length < 900) return tri; const ps = new Float32Array(O.length * 3), at = new Float32Array(O.length * 6); O.forEach((v, i) => { ps.set(v.p, i * 3); at.set([...v.n, ...v.c.map(Math.sqrt)], i * 6); });
  const jalan = (n, g) => [...MS.simplifyWithAttributes(new Uint32Array(tri), ps, 3, at, 6, [0.35, 0.35, 0.35, 0.5, 0.5, 0.5], null, n, g, [])[0]]; let r = jalan(Math.floor((tri.length * target) / 3) * 3, galat); for (let g = galat; r.length > BATAS && g < 0.006; ) r = jalan(BATAS, (g *= 1.5)); return r;
}

function tulis(f, O, OT) {
  const idx = [], ranges = [], VV = []; for (const t of OT) { const map = new Map(), v0 = VV.length, i0 = idx.length; for (const i of t) { if (!map.has(i)) { map.set(i, VV.length); VV.push(O[i]); } idx.push(map.get(i)); } ranges.push([i0, t.length, v0, VV.length - v0]); }
  const n = VV.length; if (n > 65535) throw new Error('titik terlalu banyak ' + n); const p = new Int16Array(n * 3), nr = new Int8Array(n * 3), c = new Uint8Array(n * 3), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), uv = new Uint16Array(n * 2), cl = (x) => Math.max(0, Math.min(255, Math.round(x)));
  VV.forEach((v, i) => { for (let k = 0; k < 3; k++) { p[i * 3 + k] = Math.round(v.p[k] * 12000); nr[i * 3 + k] = Math.round(v.n[k] * 127); c[i * 3 + k] = cl(Math.sqrt(v.c[k]) * 255); } const w = [...v.w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((a, x) => a + x[1], 0) || 1; w.forEach(([b, x], k) => { bi[i * 4 + k] = b; bw[i * 4 + k] = cl((x / s) * 255); }); uv.set(v.uv, i * 2); });
  const h = Buffer.alloc(256, 32); h.write(JSON.stringify({ n, i: idx.length, ranges })); const out = [h]; let o = 256; for (const a of [p, nr, c, bi, bw, uv, new Uint16Array(idx)]) { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - ((o + b.length) % 4)) % 4; out.push(b, Buffer.alloc(pad)); o += b.length + pad; }
  fs.writeFileSync(f, Buffer.concat(out)); return [n, idx.length / 3, o];
}

fs.mkdirSync(HASIL, { recursive: true });
for (const f of fs.readdirSync(ASAL).filter((x) => x.endsWith('.bin') && (!pilih.length || pilih.includes(x.slice(0, -4))))) {
  const m = baca(path.join(ASAL, f)), { O, OT, nlab } = haluskan(m, f.slice(0, -4)), tr = OT.reduce((a, t) => a + t.length / 3, 0), t2 = OT.map((t, r) => (r === 3 ? t : sederhanakan(O, t, r === 2 ? 0.62 : 0.42, r === 2 ? 0.0005 : 0.0009)));
  const [n, i, b] = tulis(path.join(HASIL, f), O, t2); console.log(f.padEnd(14), `${m.h.i / 3} -> ${Math.round(tr)} -> ${i} segitiga, ${m.n} -> ${n} titik, ${(b / 1024).toFixed(0)} KB, ${nlab} warna`);
}
