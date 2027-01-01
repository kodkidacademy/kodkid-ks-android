// Membuat karakter rahasia Adventure dari model yang sudah ada: badan dibentuk ulang, bagian dibuang/ditambah, tekstur dicat ulang.
// node tools/karakterbaru.js koki lori kades menteri   -> public/assets/chars-r/koki.bin, koki.webp, koki-k.webp, dan seterusnya (butuh Google Chrome untuk membaca & menulis webp)
import fs from 'node:fs'; import { spawn } from 'node:child_process'; import os from 'node:os'; import path from 'node:path';
import { J, ARM_BIND, buildRig } from '../shared/rig.js'; import { CHAR } from '../shared/characters.js';
import { add, sub, mul, dot, cross, len, norm, clamp, lerp, smooth, qmul, qinv, qrot } from '../shared/m3.js';
const DIR = new URL('../public/assets/chars-r/', import.meta.url), ASAL = new URL('./asal/', import.meta.url), T = 1024, bump = (x, c, s) => Math.exp(-(((x - c) / s) ** 2) / 2);

// ---------- berkas model
function baca(id, dir = DIR) {
  const b = fs.readFileSync(new URL(id + '.bin', dir)), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), h = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 0, 512))); let o = 512; const n = h.n;
  const take = (A, c) => { const a = new A(ab, o, c); o += a.byteLength; o += (4 - (o % 4)) % 4; return a; }, p = take(Int16Array, n * 3), nr = take(Int8Array, n * 3), ao = take(Uint8Array, n), bi = take(Uint8Array, n * 4), bw = take(Uint8Array, n * 4), uv = take(Uint16Array, n * 2), idx = take(Uint16Array, h.i);
  const v = Array.from({ length: n }, (_, i) => ({ p: [p[i * 3] / 12000, p[i * 3 + 1] / 12000, p[i * 3 + 2] / 12000], n: norm([nr[i * 3], nr[i * 3 + 1], nr[i * 3 + 2]]), ao: ao[i], b: [0, 1, 2, 3].map((q) => [bi[i * 4 + q], bw[i * 4 + q]]), uv: [uv[i * 2] / 65535, uv[i * 2 + 1] / 65535] }));
  for (const x of v) x.asal = x.p.slice(); return { v, bagian: h.ranges.map(([i0, ic]) => Array.from(idx.slice(i0, i0 + ic))), lids: h.lids, mouth: h.mouth };
}
function tulis(id, m) {
  const v = [], idx = [], ranges = m.bagian.map((L) => { const peta = new Map(), i0 = idx.length, v0 = v.length; for (const i of L) { if (!peta.has(i)) { peta.set(i, v.length); v.push(m.v[i]); } idx.push(peta.get(i)); } return [i0, idx.length - i0, v0, v.length - v0]; }), n = v.length;
  const h = new TextEncoder().encode(JSON.stringify({ v: 2, n, i: idx.length, ranges, lids: m.lids.map((x) => +x.toFixed(4)), mouth: m.mouth.map((x) => +x.toFixed(4)) })); if (h.length > 512 || n > 65535) throw new Error('model terlalu besar');
  const kepala = Buffer.alloc(512, 32); kepala.set(h); const K = [kepala], push = (a) => { const b = Buffer.from(a.buffer); K.push(b); if (b.length % 4) K.push(Buffer.alloc(4 - (b.length % 4))); }, R = (f, c, A) => { const a = new A(n * c); v.forEach((x, i) => f(x).forEach((q, k) => { a[i * c + k] = Math.round(q); })); push(a); };
  R((x) => x.p.map((q) => q * 12000), 3, Int16Array); R((x) => x.n.map((q) => q * 127), 3, Int8Array); R((x) => [x.ao], 1, Uint8Array); R((x) => x.b.map((q) => q[0]), 4, Uint8Array); R((x) => x.b.map((q) => q[1]), 4, Uint8Array); R((x) => x.uv.map((q) => clamp(q, 0, 1) * 65535), 2, Uint16Array); push(new Uint16Array(idx));
  fs.writeFileSync(new URL(id + '.bin', DIR), Buffer.concat(K)); console.log(id, n, 'titik', idx.length / 3, 'segitiga');
}

// ---------- bentuk
const berat = (x, set) => { let s = 0, t = 0; for (const [b, w] of x.b) { t += w; if (set.has(b)) s += w; } return t ? s / t : 0; }, S = (...n) => new Set(n.map((k) => J[k]));
const KEPALA = S('head', 'mouth', 'lids', 'hair'), LENGAN = S('armR', 'foreR', 'handR', 'fingR', 'armL', 'foreL', 'handL', 'fingL');
function komponen(m, r) { // bagian yang terhubung, titik berimpit dianggap satu
  const par = new Map(), cari = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }, L = m.bagian[r], w = (i) => { const k = m.v[i].asal.join(); if (!par.has(k)) par.set(k, k); return k; }, G = new Map();
  for (let i = 0; i < L.length; i += 3) { const a = w(L[i]); for (const q of [1, 2]) { const b = cari(w(L[i + q])), c = cari(a); if (b !== c) par.set(b, c); } }
  for (let i = 0; i < L.length; i += 3) { const g = cari(w(L[i])); if (!G.has(g)) G.set(g, { tri: [], lo: [9, 9, 9], hi: [-9, -9, -9], u0: [9, 9], u1: [-9, -9] }); const k = G.get(g); k.tri.push(L[i], L[i + 1], L[i + 2]); for (let q = 0; q < 3; q++) { const x = m.v[L[i + q]]; for (let c = 0; c < 3; c++) { k.lo[c] = Math.min(k.lo[c], x.asal[c]); k.hi[c] = Math.max(k.hi[c], x.asal[c]); } for (let c = 0; c < 2; c++) { k.u0[c] = Math.min(k.u0[c], x.uv[c]); k.u1[c] = Math.max(k.u1[c], x.uv[c]); } } }
  return [...G.values()];
}
const buang = (m, r, uji) => { m.bagian[r] = komponen(m, r).filter((k) => !uji(k)).flatMap((k) => k.tri); };
function normalLas(m) { // normal halus dari bentuk, titik berimpit disatukan
  const N = new Map(), kunci = (x) => x.asal.join(); for (const L of m.bagian) for (let i = 0; i < L.length; i += 3) { const [a, b, c] = [0, 1, 2].map((q) => m.v[L[i + q]]), n = cross(sub(b.p, a.p), sub(c.p, a.p)); for (const x of [a, b, c]) { const k = kunci(x); N.set(k, add(N.get(k) || [0, 0, 0], n)); } } return m.v.map((x) => norm(N.get(kunci(x)) || x.n));
}
function bentuk(m, lama, baru, ubah) { // proporsi baru lewat kerangka, lalu perubahan halus; normal ikut berubah
  const A = buildRig(lama), B = buildRig(baru), n0 = normalLas(m), D = A.bindW.map((q, i) => qmul(B.bindW[i], qinv(q)));
  for (const x of m.v) { let p = [0, 0, 0], t = 0; for (const [b, w] of x.b) if (w) { p = add(p, mul(add(B.bindP[b], qrot(D[b], sub(x.p, A.bindP[b]))), w)); t += w; } x.p = mul(p, 1 / t); }
  for (const x of m.v) x.p = ubah(x.p, x, B); const n1 = normalLas(m), tanda = dot(n0[0], m.v[0].n) < 0 ? -1 : 1; m.v.forEach((x, i) => { x.n = norm(add(x.n, mul(sub(n1[i], n0[i]), tanda))); }); return B;
}
// permukaan parametrik (u keliling, v tinggi): f(u, v) -> titik; uvk = [x, y, lebar, tinggi] di atlas (piksel dari kiri atas)
function permukaan(m, r, nu, nv, f, uvk, tulang, ao = () => 255) {
  const g = m.v.length, L = m.bagian[r], id = (i, j) => g + j * (nu + 1) + i;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, e = 0.004, c = f(u, v), du = sub(f(u + e, v), f(u - e, v)), dv = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e))), p = c; let n = cross(dv, du); if (len(n) < 1e-9) n = [0, 1, 0]; m.v.push({ p, asal: [9 + g, i % nu, j], n: norm(n), ao: ao(u, v), b: tulang(p), uv: [(uvk[0] + u * uvk[2]) / T, 1 - (uvk[1] + (1 - v) * uvk[3]) / T] }); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) L.push(id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
}
const satu = (n) => () => [[J[n], 255], [0, 0], [0, 0], [0, 0]];

// ---------- gambar: Chrome membaca dan menulis webp
async function chrome() {
  const cari = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((f) => fs.existsSync(f)), port = 9477, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kunuha-'));
  const ch = spawn(cari, ['--headless=new', '--no-first-run', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, 'about:blank']); let v; while (!v) try { v = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch { await new Promise((r) => setTimeout(r, 150)); }
  const ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0; const P = new Map(); ws.onmessage = (e) => { const d = JSON.parse(e.data); P.get(d.id)?.(d); P.delete(d.id); };
  const ev = async (x) => { const d = await new Promise((r) => { P.set(++n, r); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: x, awaitPromise: true, returnByValue: true } })); }); if (d.result.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description); return d.result.result.value; };
  await ev(`window.k=document.createElement('canvas');window.g=k.getContext('2d',{willReadFrequently:true,colorSpace:'srgb'});0`);
  return {
    async buka(id, dir = DIR) { const b = fs.readFileSync(new URL(id + '.webp', dir)).toString('base64'), s = await ev(`(async()=>{const e=new Image();e.src='data:image/webp;base64,${b}';await e.decode();k.width=k.height=${T};g.clearRect(0,0,${T},${T});g.drawImage(e,0,0);const d=g.getImageData(0,0,${T},${T}).data;let s='';for(let i=0;i<d.length;i+=32768)s+=String.fromCharCode(...d.subarray(i,i+32768));return btoa(s)})()`); return new Uint8Array(Buffer.from(s, 'base64')); },
    async simpan(id, d) { for (const [n2, uk, q] of [['', T, 0.86], ['-k', T / 2, 0.84]]) { const s = await ev(`(async()=>{const s=atob('${Buffer.from(d).toString('base64')}'),a=new Uint8ClampedArray(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);k.width=k.height=${T};g.putImageData(new ImageData(a,${T},${T}),0,0);const c=document.createElement('canvas');c.width=c.height=${uk};const h=c.getContext('2d');h.imageSmoothingQuality='high';h.drawImage(k,0,0,${uk},${uk});return c.toDataURL('image/webp',${q}).split(',')[1]})()`); fs.writeFileSync(new URL(id + n2 + '.webp', DIR), Buffer.from(s, 'base64')); } },
    async gambar(d, [x0, y0, w, h], kode) { const s = await ev(`(async()=>{k.width=${w};k.height=${h};const w=${w},h=${h};${kode};const d=g.getImageData(0,0,w,h).data;let s='';for(let i=0;i<d.length;i+=32768)s+=String.fromCharCode(...d.subarray(i,i+32768));return btoa(s)})()`), b = Buffer.from(s, 'base64'); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let q = 0; q < 4; q++) d[((y0 + y) * T + x0 + x) * 4 + q] = b[(y * w + x) * 4 + q]; }, // lukis bagian atlas dengan perintah kanvas: g, w, h
    tutup() { ws.close(); ch.kill(); setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* biarkan */ } process.exit(0); }, 700); },
  };
}
const ambil = (d, x, y) => { const X = clamp(x, 0, T - 1.001), Y = clamp(y, 0, T - 1.001), i = X | 0, j = Y | 0, a = X - i, b = Y - j, q = (p, r, c) => d[(r * T + p) * 4 + c]; return [0, 1, 2].map((c) => lerp(lerp(q(i, j, c), q(i + 1, j, c), a), lerp(q(i, j + 1, c), q(i + 1, j + 1, c), a), b)); };
// cat semua texel milik daftar segitiga: warna(p bentuk asal, x, y piksel, warna lama) -> [r,g,b] atau null; tepi dilebarkan 2 piksel supaya sambungan tidak bocor
function cat(m, d, tri, warna) {
  const lama = d.slice(), kena = new Uint8Array(T * T);
  for (const lebar of [0, 2.2]) for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((q) => m.v[tri[i + q]]), P = [a, b, c].map((v) => [v.uv[0] * T - 0.5, (1 - v.uv[1]) * T - 0.5]), L = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]); if (Math.abs(L) < 1e-6) continue;
    const x0 = Math.max(0, Math.floor(Math.min(...P.map((q) => q[0])) - lebar)), x1 = Math.min(T - 1, Math.ceil(Math.max(...P.map((q) => q[0])) + lebar)), y0 = Math.max(0, Math.floor(Math.min(...P.map((q) => q[1])) - lebar)), y1 = Math.min(T - 1, Math.ceil(Math.max(...P.map((q) => q[1])) + lebar)), tepi = [0, 1, 2].map((q) => { const A = P[(q + 1) % 3], B = P[(q + 2) % 3]; return (Math.hypot(A[0] - B[0], A[1] - B[1]) * (lebar + 0.05)) / Math.abs(L); });
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * T + x; if (kena[k]) continue; const w1 = ((x - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (y - P[0][1])) / L, w2 = ((P[1][0] - P[0][0]) * (y - P[0][1]) - (x - P[0][0]) * (P[1][1] - P[0][1])) / L, w0 = 1 - w1 - w2; if (w0 < -tepi[0] || w1 < -tepi[1] || w2 < -tepi[2]) continue;
      const r = warna([0, 1, 2].map((q) => a.asal[q] * w0 + b.asal[q] * w1 + c.asal[q] * w2), x, y, [lama[k * 4], lama[k * 4 + 1], lama[k * 4 + 2]], a); if (!r) continue; kena[k] = 1; for (let q = 0; q < 3; q++) d[k * 4 + q] = clamp(r[q], 0, 255);
    }
  }
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), campur = (a, b, t) => a.map((x, i) => lerp(x, b[i], clamp(t, 0, 1))), terang = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255, kali = (c, k) => c.map((x) => x * k);
const kotak = (d, k, w) => { for (let y = k[1]; y < k[1] + k[3]; y++) for (let x = k[0]; x < k[0] + k[2]; x++) { const c = w((x - k[0]) / k[2], (y - k[1]) / k[3]), i = (y * T + x) * 4; for (let q = 0; q < 3; q++) d[i + q] = clamp(c[q], 0, 255); d[i + 3] = 255; } };
const rata = (d, x0, y0, x1, y1) => { const s = [0, 0, 0]; let n = 0; for (let y = y0 | 0; y < y1; y += 2) for (let x = x0 | 0; x < x1; x += 2) { for (let q = 0; q < 3; q++) s[q] += d[(y * T + x) * 4 + q]; n++; } return s.map((x) => x / n); };

// ---------- pembantu bersama untuk karakter baru
// menebalkan badan: perut, dada, dan anggota badan [dari, ke, kali]
function tebal(p, x, R, o, bd = 1 - berat(x, KEPALA) - berat(x, LENGAN)) {
  const y = p[1]; if (bd > 0.02) { const py = R.bindP[J.belly][1], g = bump(y, py - 0.02, y > py ? 0.17 : 0.2), dd = bump(y, R.bindP[J.chest][1] + 0.1, 0.1), sx = 1 + o.pinggang * g + o.dadaX * dd, sz = 1 + (p[2] > 0 ? o.perut * smooth(p[2] / 0.08) : o.punggung) * g + o.dadaZ * dd; p = [lerp(p[0], p[0] * sx, bd), y, lerp(p[2], p[2] * sz, bd)]; } return p;
}
function anggota(p, x, R, daftar) { for (const s of ['R', 'L']) for (const [a, b, k] of daftar) { const w = berat(x, S(a + s)); if (w < 0.02) continue; const A = R.bindP[J[a + s]], D = norm(sub(R.bindP[J[b + s]], A)), q = sub(p, A), pr = add(A, mul(D, dot(q, D))); p = add(p, mul(sub(p, pr), (k - 1) * w)); } return p; }
const utuh = (m, y) => { for (const k of komponen(m, 2)) if (k.lo[1] > y) { const V = [...new Set(k.tri)], p0 = V.reduce((s, i) => add(s, m.v[i].asal), [0, 0, 0]).map((q) => q / V.length), p1 = V.reduce((s, i) => add(s, m.v[i].p), [0, 0, 0]).map((q) => q / V.length); for (const i of V) m.v[i].p = add(p1, sub(m.v[i].asal, p0)); } }; // bola mata, gigi, dan lidah bergeser utuh supaya tidak penyok
function lingkar(kpl, zc, N = 48) { // jari-jari kepala menurut arah, dihaluskan
  const R0 = Array(N).fill(0); for (const v of kpl) { const a = Math.atan2(v.p[0], v.p[2] - zc), r = Math.hypot(v.p[0], v.p[2] - zc); for (let i = 0; i < N; i++) { const da = Math.abs(((((i / N) * 2 * Math.PI - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); if (da < 0.22) R0[i] = Math.max(R0[i], r); } }
  for (let t = 0; t < 3; t++) R0.splice(0, N, ...R0.map((r, i) => (r + R0[(i + 1) % N] + R0[(i + N - 1) % N]) / 3)); return (u) => { const q = (((u % 1) + 1) % 1) * N, i = Math.floor(q); return lerp(R0[i % N], R0[(i + 1) % N], q - i) + 0.007; };
}
// menyalin bagian dari model lain: titik dipindah lewat kerangka, letaknya di atlas diganti ke kotak piksel baru
function salin(m, r, dari, k, bDari, bKe, kotakUV) {
  const A = buildRig(bDari), B = buildRig(bKe), D = A.bindW.map((q, i) => qmul(B.bindW[i], qinv(q))), peta = new Map(), g = m.v.length;
  for (const i of k.tri) { if (!peta.has(i)) { const x = dari.v[i]; let p = [0, 0, 0], t = 0; for (const [b, w] of x.b) if (w) { p = add(p, mul(add(B.bindP[b], qrot(D[b], sub(x.p, A.bindP[b]))), w)); t += w; } p = mul(p, 1 / t); const u = (x.uv[0] - k.u0[0]) / (k.u1[0] - k.u0[0]), v = (x.uv[1] - k.u0[1]) / (k.u1[1] - k.u0[1]); peta.set(i, m.v.length); m.v.push({ ...x, p, asal: p.slice(), uv: [(kotakUV[0] + u * kotakUV[2]) / T, 1 - (kotakUV[1] + (1 - v) * kotakUV[3]) / T] }); } m.bagian[r].push(peta.get(i)); }
  return m.v.slice(g);
}

// permukaan terdepan daftar segitiga di titik (x, y), -9 = tidak ada; dipakai menempelkan tulisan atau kain
function depan(m, tri, px, py) { let z = -9; for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [0, 1, 2].map((q) => m.v[tri[t + q]].p), L = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(L) < 1e-9) continue; const w1 = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / L, w2 = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / L; if (w1 >= -0.01 && w2 >= -0.01 && w1 + w2 <= 1.01) z = Math.max(z, a[2] + (b[2] - a[2]) * w1 + (c[2] - a[2]) * w2); } return z; }

// melepas ikat pinggang dan gespernya: satu cincin utuh di pinggang, tidak berbagi titik dengan baju maupun celana
const tanpaSabuk = (m, R) => { const n = m.bagian[2].length, y = R.bindP[J.hips][1]; buang(m, 2, (k) => k.tri.length === 240 && k.hi[0] - k.lo[0] > 0.3 && Math.abs(k.lo[1] - y) < 0.12); if (m.bagian[2].length !== n - 240) throw new Error('ikat pinggang tidak ditemukan'); buang(m, 2, (k) => k.hi[0] - k.lo[0] < 0.1 && k.lo[2] > 0.06 && k.lo[1] > y - 0.1 && k.hi[1] < y + 0.1); return m; };
const sabuk = (id) => async () => [tanpaSabuk(baca(id, ASAL), buildRig(CHAR[id].body))]; // hanya bentuknya yang berubah, teksturnya tetap

// setelan jas Bos Tikus untuk Bung Menteri dan Pak Presiden: jas dipendekkan dan jatuh di luar celana, celana di baliknya tidak digambar, ujung jas tidak terbelah mengikuti paha
function rapikanJas(m, B, jas, celana) {
  const H = B.bindP[J.hips][1], kj = [...new Set(jas.tri)].map((i) => m.v[i]).filter((x) => berat(x, LENGAN) < 0.3 && x.p[1] < H + 0.12), cl = lingkar([...new Set(celana.tri)].map((i) => m.v[i]).filter((x) => x.p[1] > H - 0.2), 0);
  for (const x of kj) { if (x.p[1] < H) x.p[1] = H - (H - x.p[1]) * 0.58; const r = Math.hypot(x.p[0], x.p[2]), t = smooth((H + 0.1 - x.p[1]) / 0.1), k = lerp(r, Math.max(r, cl(Math.atan2(x.p[0], x.p[2]) / (2 * Math.PI) + 1) + 0.006 + 0.05 * Math.max(0, x.p[2] / Math.max(r, 0.02)) * t), t) / Math.max(r, 0.02); x.p[0] *= k; x.p[2] *= k; }
  const L = new Set(); for (let i = 0; i < celana.tri.length; i += 3) if (celana.tri.slice(i, i + 3).every((k) => m.v[k].p[1] > H - 0.055)) L.add(celana.tri.slice(i, i + 3).join()); m.bagian[1] = m.bagian[1].filter((_, i, A) => { const q = i - (i % 3); return !L.has(A.slice(q, q + 3).join()); });
  const PAHA = S('thighR', 'thighL', 'shinR', 'shinL', 'cloth'); for (const i of new Set(jas.tri)) m.v[i].b = m.v[i].b.map(([b, w]) => [PAHA.has(b) ? J.hips : b, w]);
}
function tempelNama(m, jas, nama, papan) { // tulisan punggung dan papan nama menempel di permukaan jas
  const jt = jas.tri, blk = { v: m.v.map((x) => ({ p: [x.p[0], x.p[1], -x.p[2]] })) }; for (const x of nama) { x.p = [x.p[0] * 1.35, x.p[1] - 0.03, x.p[2]]; const z = depan(blk, jt, x.p[0], x.p[1]); if (z > -1) x.p[2] = -z - 0.006; } const c = [...papan].reduce((s, x) => add(s, mul(x.p, 1 / papan.size)), [0, 0, 0]); for (const x of papan) { x.p = [c[0] + 0.012 + (x.p[0] - c[0]) * 1.35, c[1] + (x.p[1] - c[1]) * 1.9, x.p[2]]; const z = depan(m, jt, x.p[0], x.p[1]); if (z > -1) x.p[2] = z + 0.006; }
}

const PEMBUAT = {
  polisi: sabuk('polisi'), tentara: sabuk('tentara'), preman: sabuk('preman'),
  // dr. Edan: bagian bawah jas bergerak persis seperti celana di baliknya supaya tidak ditembus paha, dan sedikit lebih pendek
  async dokter() {
    const m = baca('dokter', ASAL), K = komponen(m, 1), rok = K.find((k) => k.lo[1] > 0.5 && k.lo[1] < 0.6 && k.hi[1] < 0.95), celana = K.find((k) => k.lo[1] < 0.1), VC = [...new Set(celana.tri)].map((i) => m.v[i]), atas = rok.hi[1], sudut = (p) => Math.atan2(p[0], p[2]);
    const ikut = new Map(), tetangga = new Map(), kunci = (i) => m.v[i].p.map((q) => Math.round(q * 2e4)).join() + (sudut(m.v[i].p) < 0 ? 'L' : 'R'), K0 = new Map([...new Set(rok.tri)].map((i) => [i, kunci(i)]));
    for (let t = 0; t < rok.tri.length; t += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const p = K0.get(rok.tri[t + a]), q = K0.get(rok.tri[t + b]); if (!tetangga.has(p)) tetangga.set(p, new Set()); if (p.slice(-1) === q.slice(-1)) tetangga.get(p).add(q); }
    for (const i of K0.keys()) {
      const x = m.v[i], s0 = sudut(x.p), rr = Math.hypot(x.p[0], x.p[2]), tp = Math.sign(s0) * Math.max(0, Math.abs(s0) - 0.36 * smooth((0.95 - Math.abs(s0)) / 0.83)), lewat = Math.abs(s0) < 0.36 * smooth((0.95 - Math.abs(s0)) / 0.83) ? Math.abs(s0) - 0.36 * smooth((0.95 - Math.abs(s0)) / 0.83) : 0, s1 = lewat ? Math.sign(s0) * lewat : tp, luar = s0 < 0 ? 0.004 : -0.002; // bukaan depan bertumpuk beberapa sentimeter
      const [X, Y, Z] = [Math.sin(s1) * (rr + luar), x.p[1], Math.cos(s1) * (rr + luar)], a = Math.abs(s0), Y2 = atas - (atas - Y) * 0.84, sisi = s0 < 0 ? 'L' : 'R', w = new Map(), dekat = VC.map((v) => [Math.hypot(v.p[0] - Math.sin(s0) * rr * 0.8, (v.p[1] - Y2) * 1.6, v.p[2] - Z * 0.7), v]).sort((p, q) => p[0] - q[0]).slice(0, 8);
      for (const [d, v] of dekat) for (const [b, q] of v.b) if (q) w.set(b, (w.get(b) || 0) + q / (d * d + 1e-4));
      const paha = (k) => (w.get(J['thigh' + k]) || 0) + (w.get(J['shin' + k]) || 0), p = paha('R') + paha('L'), h = [...w.values()].reduce((s, q) => s + q, 0), t = p / h, lain = 0.5 * smooth((a - 2.3) / 0.84); // belahan belakang: kedua paha berbagi
      ikut.set(K0.get(i), t); x.sisa = { sisi, lain }; x.p = [X, Y2, Z];
    }
    for (let n = 0; n < 10; n++) { const lama = new Map(ikut); for (const [k, s] of tetangga) ikut.set(k, [...s].reduce((j, q) => j + lama.get(q), 0) / s.size); } // diratakan supaya tepi jas tidak bergerigi
    for (const [i, k] of K0) {
      const x = m.v[i], t = ikut.get(k), { sisi, lain } = x.sisa; delete x.sisa; x.b = [[J['kain' + sisi], t * (1 - lain)], [J['kain' + (sisi === 'R' ? 'L' : 'R')], t * lain], [J.hips, 1 - t], [0, 0]].map(([b, q]) => [b, Math.round(q * 255)]);
    }
    // celana yang selalu tertutup jas dibuang: sisi dan belakangnya; bagian depan dan selangkangan dikempiskan ke dalam
    const buangT = new Set(); for (let t = 0; t < celana.tri.length; t += 3) { const V = [0, 1, 2].map((q) => m.v[celana.tri[t + q]].p), lo = Math.min(...V.map((p) => p[1])); if (lo > 0.98 || (lo > 0.72 && V.every((p) => Math.abs(sudut(p)) > 1.1 && Math.hypot(p[0], p[2]) > 0.08))) buangT.add(celana.tri.slice(t, t + 3).join()); }
    for (const v of VC) { const k = 1 - 0.22 * smooth((v.p[1] - 0.84) / 0.1); v.p = [v.p[0] * k, v.p[1], v.p[2] * k]; }
    const L = m.bagian[1], B = []; for (let t = 0; t < L.length; t += 3) if (!buangT.has(`${L[t]},${L[t + 1]},${L[t + 2]}`)) B.push(L[t], L[t + 1], L[t + 2]); m.bagian[1] = B; return [m];
  },
  // Mas Gajian: model aslinya (gondrong, disimpan di tools/asal) diberi rambut acak-acakan dr. Edan berwarna hitam
  async pegawai(C) {
    const m = baca('pegawai', ASAL), md = baca('dokter'), d = await C.buka('pegawai', ASAL), rd = await C.buka('dokter');
    m.bagian[4] = []; for (const k of komponen(md, 4)) salin(m, 4, md, k, CHAR.dokter.body, CHAR.pegawai.body, [k.u0[0] * T + 8, T - k.u1[1] * T + 22, (k.u1[0] - k.u0[0]) * T, (k.u1[1] - k.u0[1]) * T]);
    for (let y = 740; y < 996; y++) for (let x = 256; x < 512; x++) { const a = (y * T + x) * 4, b = ((y + 22) * T + x + 8) * 4, l = terang([rd[a], rd[a + 1], rd[a + 2]]); [34, 31, 33].forEach((q, k) => { d[b + k] = clamp(q * (0.25 + 1.3 * l * l), 0, 255); }); d[b + 3] = rd[a + 3]; }
    const h = buildRig(CHAR.pegawai.body).bindP[J.head]; cat(m, d, m.bagian[0], (p, x, y, c) => { // kulit kepala di bawah rambut ikut hitam
      const Y = p[1] - h[1], Z = p[2] - h[2], ax = Math.abs(p[0]); if (Y < -0.12) return null; const garis = Z < -0.035 ? -0.045 : Z < 0.03 ? lerp(-0.045, 0.045, smooth((Z + 0.035) / 0.03)) : lerp(0.045, 0.088, smooth((Z - 0.03) / 0.05)), telinga = ax > 0.077 && Z > -0.045 && Y < 0.05 ? 0 : 1; // telinga tetap warna kulit
      return campur(c, kali([26, 23, 24], 0.8 + 0.4 * Math.abs(Math.sin(p[0] * 1900 + p[2] * 300))), smooth((Y - garis) / 0.012 + 0.5) * telinga);
    });
    return [tanpaSabuk(m, buildRig(CHAR.pegawai.body)), d];
  },

  // Bung Menteri: jas biru rapi berdasi emas dari setelan Bos Tikus yang dirampingkan, rambut klimis Den Cuan dihitamkan dengan pelipis beruban
  async menteri(C) {
    const m = baca('koruptor'), ms = baca('sultan'), lama = CHAR.koruptor.body, baru = CHAR.menteri.body, d = await C.buka('koruptor'), rs = await C.buka('sultan'), L0 = buildRig(lama), h0 = L0.bindP[J.head], yk = buildRig(CHAR.nasgor.body).bindP[J.head][1] - h0[1];
    buang(m, 2, (k) => (k.tri.length === 108 || k.tri.length === 24 || (k.lo[1] > 1.49 && k.u0[0] > 0.9))); // kalung dan kacamata hitam
    const cari1 = (n) => komponen(m, 1).find((k) => k.tri.length === n), jas = cari1(4974), celana = cari1(2469), dasi = cari1(153), kemeja = cari1(513), manset = [177, 183].map(cari1);
    // --- rambut: satu topi rambut utuh, dikecilkan mengikuti kepala
    const RB = [300, 766], rambut = new Set(); for (const k of komponen(ms, 4)) for (const x of salin(m, 4, ms, k, CHAR.sultan.body, lama, [RB[0] + k.u0[0] * T - 258, RB[1] + (T - k.u1[1] * T) - 742, (k.u1[0] - k.u0[0]) * T, (k.u1[1] - k.u0[1]) * T])) { x.p = x.p.map((q, i) => h0[i] + (q - h0[i]) * [0.9, 0.955, 0.945][i]); rambut.add(x); }
    for (let y = 0; y < 252; y++) for (let x = 0; x < 252; x++) { const a = ((742 + y) * T + 258 + x) * 4, b = ((RB[1] + y) * T + RB[0] + x) * 4, l = terang([rs[a], rs[a + 1], rs[a + 2]]); for (let q = 0; q < 3; q++) d[b + q] = clamp([30, 27, 28][q] * (0.45 + 3.6 * l), 0, 255); d[b + 3] = rs[a + 3]; }
    const uban = (p) => smooth((Math.abs(p[0]) - 0.055) / 0.014) * smooth((h0[1] + 0.075 - p[1]) / 0.03) * smooth((p[2] - h0[2] + 0.075) / 0.03); cat(m, d, m.bagian[4], (p, x, y, c, v) => campur(c, kali([176, 176, 180], 0.55 + terang(c) * 3), uban(p) * (0.6 + 0.16 * Math.sin(p[2] * 1700 + p[1] * 500) + 0.14 * Math.sin(p[2] * 2900 - p[1] * 900))));
    // --- wajah: kulit sawo matang, alis tebal, kulit kepala hitam di bawah rambut
    cat(m, d, m.bagian[0], (p0, x, y, c) => {
      const p = [p0[0], p0[1] + yk, p0[2]], ax = Math.abs(p[0]), Y = p0[1] - h0[1], Z = p0[2] - h0[2], bulu = 0.8 + 0.4 * Math.abs(Math.sin(p[0] * 2100 + p[1] * 700) * Math.sin(p[1] * 1700 - p[2] * 900)); let r = [c[0] * 0.94, c[1] * 0.88, c[2] * 0.83]; if (Y < -0.14) return r;
      r = campur(r, [206, 112, 84], 0.22 * (p[2] > 0.02 ? bump(ax, 0.042, 0.014) * bump(p[1], 1.572, 0.014) : 0)); const s = (ax - 0.012) / 0.044, al = p[2] > 0.03 && s > 0 && s < 1 ? clamp((0.0052 * (1 - s * 0.55) * Math.min(1, s * 6 + 0.5) - Math.abs(p[1] - (1.6125 + 0.007 * Math.sin(Math.min(1, s * 0.9 + 0.05) * Math.PI)))) / 0.0014 + 0.4, 0, 1) : 0; r = campur(r, kali([34, 27, 24], bulu), al * 0.95);
      const garis = Z < -0.035 ? -0.035 : Z < 0.03 ? lerp(-0.035, 0.05, smooth((Z + 0.035) / 0.03)) : lerp(0.05, 0.1, smooth((Z - 0.03) / 0.05)), telinga = ax > 0.067 && Z > -0.045 && Y < 0.05 ? 0 : 1; return campur(r, kali([30, 26, 26], bulu), smooth((Y - garis) / 0.012 + 0.5) * telinga);
    });
    // --- jas biru, dasi emas, kemeja putih, saputangan emas
    const BIRU = [33, 62, 116], lj = terang(rata(d, 110, 130, 190, 230)), kain = (p, c, k = 1) => kali(BIRU, clamp(0.55 + 0.45 * (terang(c) / lj), 0.6, 1.25) * k);
    cat(m, d, jas.tri, (p, x, y, c) => (terang(c) > 0.45 ? [232, 178, 52] : kain(p, c))); cat(m, d, celana.tri, (p, x, y, c) => kain(p, c, 0.9));
    cat(m, d, dasi.tri, (p, x, y, c) => { const g = (((p[1] * 1.0 + p[0] * 0.9) / 0.03) % 1 + 1) % 1; return g < 0.28 ? [150, 92, 20] : [226, 170, 46]; }); for (const k of [kemeja, ...manset]) if (k) cat(m, d, k.tri, (p, x, y, c) => kali([250, 250, 250], clamp(0.35 + terang(c) * 0.75, 0.7, 1)));
    // --- tulisan: nama di punggung (baris atas), papan nama di dada (baris bawah)
    for (const i of new Set(m.bagian[3])) m.v[i].uv[1] /= 2; const nama = new Set(), lb = komponen(ms, 3)[0]; for (const x of salin(m, 3, ms, lb, CHAR.sultan.body, lama, [0, 0, T, T / 2])) nama.add(x); const papan = new Set([...new Set(m.bagian[3])].map((i) => m.v[i]).filter((x) => !nama.has(x)));
    // --- bentuk: perut rata, dada bidang, kepala sebanding dengan tinggi badan, rahang tegas
    const kainKemeja = new Set(kemeja.tri.map((i) => m.v[i])), ax = (x) => Math.abs(x.asal[0]), SK = 1.085, B = bentuk(m, lama, baru, (p, x, R) => {
      const kl = rambut.has(x) ? 1 : berat(x, KEPALA), ln = rambut.has(x) ? 0 : berat(x, LENGAN), h = R.bindP[J.head]; p = tebal(p, x, R, { pinggang: -0.12, dadaX: 0.05, perut: -0.36, punggung: -0.04, dadaZ: 0.02 }, 1 - kl - ln);
      if (kainKemeja.has(x) && p[2] > 0 && ax(x) < 0.3) p[2] -= 0.007 * smooth((1.4 - x.asal[1]) / 0.03); // dada kemeja tidak menembus kerah jas
      p = anggota(p, x, R, [['arm', 'fore', 1.0], ['fore', 'hand', 0.97], ['hand', 'fing', 1.05], ['thigh', 'shin', 0.94], ['shin', 'foot', 0.95]]);
      if (kl > 0.02) { const Y = p[1] - h[1] + h0[1] + yk, o = p.slice(), pipi = bump(Y, 1.545, 0.03), dagu = bump(Y, 1.497, 0.018); if (Y < 1.6) { o[0] *= 1 - 0.1 * pipi + 0.02 * dagu; if (p[2] > 0) o[2] += 0.006 * dagu * smooth((p[2] - 0.03) / 0.04); } for (let q = 0; q < 3; q++) o[q] = h[q] + (o[q] - h[q]) * SK; p = p.map((q, k) => lerp(q, o[k], kl)); }
      return p;
    });
    rapikanJas(m, B, jas, celana); tempelNama(m, jas, nama, papan);
    m.lids = m.lids.map((q) => q * SK); if (Array.isArray(m.mouth)) m.mouth = m.mouth.map((q) => q * SK); return [m, d];
  },

  // Pak Presiden: setelan jas dan celana putih, dasi merah, peci hitam, kacamata hitam, sepatu emas, perut makmur
  async presiden(C) {
    const m = baca('koruptor'), ms = baca('sultan'), mk = baca('ketoprak'), lama = CHAR.koruptor.body, baru = CHAR.presiden.body, d = await C.buka('koruptor'), L0 = buildRig(lama), h0 = L0.bindP[J.head], yk = buildRig(CHAR.nasgor.body).bindP[J.head][1] - h0[1];
    buang(m, 2, (k) => k.tri.length === 108 || k.tri.length === 24); // kalung tikus
    const cari1 = (n) => komponen(m, 1).find((k) => k.tri.length === n), jas = cari1(4974), celana = cari1(2469), dasi = cari1(153), kemeja = cari1(513), manset = [177, 183].map(cari1), kancing = komponen(m, 1).filter((k) => k.tri.length < 60), sepatu = komponen(m, 2).filter((k) => k.hi[1] < 0.25);
    // --- peci beludru hitam dari Bang Ulek, dipaskan ke kepala
    const PC = [2, 900, 128, 60], peci = new Set(salin(m, 1, mk, komponen(mk, 1).find((k) => k.tri.length === 468), CHAR.ketoprak.body, lama, PC)); kotak(d, [PC[0] - 2, PC[1] - 4, PC[2] + 4, PC[3] + 8], (u, v) => kali([27, 26, 31], 0.85 + 0.35 * Math.abs(Math.sin(u * 220) * Math.sin(v * 90))));
    // --- wajah: kulit sawo matang hangat, rambut cepak beruban di bawah peci, alis tebal, kumis tipis rapi
    cat(m, d, m.bagian[0], (p0, x, y, c) => {
      const p = [p0[0], p0[1] + yk, p0[2]], ax = Math.abs(p[0]), Y = p0[1] - h0[1], Z = p0[2] - h0[2], bulu = 0.8 + 0.4 * Math.abs(Math.sin(p[0] * 2100 + p[1] * 700) * Math.sin(p[1] * 1700 - p[2] * 900)); let r = [c[0] * 0.97, c[1] * 0.92, c[2] * 0.87]; if (Y < -0.14) return r;
      r = campur(r, [214, 116, 88], 0.26 * (p[2] > 0.02 ? bump(ax, 0.044, 0.015) * bump(p[1], 1.57, 0.015) : 0));
      const s = (ax - 0.012) / 0.044, al = p[2] > 0.03 && s > 0 && s < 1 ? clamp((0.005 * (1 - s * 0.5) * Math.min(1, s * 6 + 0.5) - Math.abs(p[1] - (1.618 + 0.007 * Math.sin(Math.min(1, s * 0.9 + 0.05) * Math.PI)))) / 0.0014 + 0.4, 0, 1) : 0; r = campur(r, kali([44, 38, 36], bulu), al * 0.9);
      const t = ax / 0.031, km = p[2] > 0.04 && t < 1 ? clamp((0.0034 * Math.sqrt(Math.max(0, 1 - t ** 3)) * (ax < 0.0035 ? 0.2 : 1) - Math.abs(p[1] - (1.5578 - 0.004 * t ** 2))) / 0.0013 + 0.5, 0, 1) : 0; r = campur(r, kali([40, 34, 32], bulu), km * 0.95);
      const garis = Z < -0.035 ? -0.03 : Z < 0.03 ? lerp(-0.03, 0.05, smooth((Z + 0.035) / 0.03)) : lerp(0.05, 0.1, smooth((Z - 0.03) / 0.05)), telinga = ax > 0.067 && Z > -0.045 && Y < 0.05 ? 0 : 1; return campur(r, kali(campur([40, 36, 36], [168, 166, 166], 0.75 * smooth((ax - 0.045) / 0.02) * smooth((Z + 0.06) / 0.05)), bulu), smooth((Y - garis) / 0.014 + 0.5) * telinga * 0.95);
    });
    // --- setelan putih gading, kemeja putih, dasi dan saputangan merah, kancing emas, sepatu emas
    const PUTIH = [222, 219, 211], MERAH = [178, 24, 40], EMAS = [226, 168, 48], lj = terang(rata(d, 110, 130, 190, 230)), kain = (c, k = 1) => kali(PUTIH, clamp(0.72 + 0.28 * (terang(c) / lj), 0.74, 1.04) * k);
    cat(m, d, jas.tri, (p, x, y, c) => (terang(c) > 0.45 ? MERAH : kain(c))); cat(m, d, celana.tri, (p, x, y, c) => kain(c, 1.03));
    cat(m, d, dasi.tri, (p, x, y, c) => { const g = (((p[1] + p[0] * 0.9) / 0.032) % 1 + 1) % 1; return g < 0.16 ? [232, 182, 74] : MERAH; }); for (const k of [kemeja, ...manset]) if (k) cat(m, d, k.tri, (p, x, y, c) => kali([252, 252, 252], clamp(0.35 + terang(c) * 0.75, 0.72, 1)));
    for (const k of sepatu) cat(m, d, k.tri, (p, x, y, c) => (p[1] < 0.014 ? [92, 58, 20] : kali(EMAS, clamp(0.78 + terang(c) * 1.1, 0.75, 1.25))));
    const KE = [140, 900, 24, 60]; kotak(d, [KE[0] - 4, KE[1] - 4, KE[2] + 8, KE[3] + 8], (u, v) => (v > 0.5 ? [250, 248, 240] : kali(EMAS, 0.92 + 0.16 * Math.abs(Math.sin(v * 130))))); for (const k of kancing) for (const i of new Set(k.tri)) m.v[i].uv = [(KE[0] + 12) / T, 1 - (KE[1] + 12) / T];
    // --- tulisan: nama di punggung (baris atas), papan nama di dada (baris bawah)
    for (const i of new Set(m.bagian[3])) m.v[i].uv[1] /= 2; const nama = new Set(salin(m, 3, ms, komponen(ms, 3)[0], CHAR.sultan.body, lama, [0, 0, T, T / 2])), papan = new Set([...new Set(m.bagian[3])].map((i) => m.v[i]).filter((x) => !nama.has(x)));
    // --- bentuk: perut buncit seperti Om Kades, dada bidang, pipi berisi
    const kainKemeja = new Set(kemeja.tri.map((i) => m.v[i])), SK = 1.07, B = bentuk(m, lama, baru, (p, x, R) => {
      const kl = berat(x, KEPALA), ln = berat(x, LENGAN), h = R.bindP[J.head]; p = tebal(p, x, R, { pinggang: 0.13, dadaX: 0.06, perut: 0.22, punggung: 0.06, dadaZ: 0.08 }, 1 - kl - ln);
      if (kainKemeja.has(x) && p[2] > 0 && Math.abs(x.asal[0]) < 0.3) p[2] -= 0.005 * smooth((1.4 - x.asal[1]) / 0.03);
      p = anggota(p, x, R, [['arm', 'fore', 1.08], ['fore', 'hand', 1.02], ['hand', 'fing', 1.05], ['thigh', 'shin', 1.03], ['shin', 'foot', 1.0]]);
      if (kl > 0.02) { const Y = p[1] - h[1] + h0[1] + yk, o = p.slice(), pipi = bump(Y, 1.548, 0.03), dagu = bump(Y, 1.5, 0.02); if (Y < 1.6) { o[0] *= 1 + 0.03 * pipi + 0.05 * dagu; if (p[2] > 0) o[2] += 0.004 * dagu * smooth((p[2] - 0.03) / 0.04); } for (let q = 0; q < 3; q++) o[q] = h[q] + (o[q] - h[q]) * SK; p = p.map((q, k) => lerp(q, o[k], kl)); }
      return p;
    });
    rapikanJas(m, B, jas, celana);
    { // bagian bawah jas jatuh rata dari titik perut terlebar, lipatan di bawah perut diluruskan
      const H = B.bindP[J.hips][1], badan = [...new Set(jas.tri)].map((i) => m.v[i]).filter((x) => berat(x, LENGAN) < 0.3), N = 72, BR = 22, atas = H + 0.25, bawah = Math.min(...badan.map((x) => x.p[1])), sd = (x) => (Math.atan2(x.p[0], x.p[2]) / (2 * Math.PI) + 1) * N, SB = new Set(badan);
      const TR = []; for (let i = 0; i < jas.tri.length; i += 3) { const q = [0, 1, 2].map((k) => m.v[jas.tri[i + k]]); if (q.every((x) => SB.has(x))) TR.push(q.map((x) => x.p.slice())); }
      const sinar = (a, y) => { const dx = Math.sin(a), dz = Math.cos(a); let R = 0; for (const [A, C, E] of TR) { if ((A[1] > y && C[1] > y && E[1] > y) || (A[1] < y && C[1] < y && E[1] < y)) continue; const P = []; for (const [p, q] of [[A, C], [C, E], [E, A]]) if ((p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]) { const t = (y - p[1]) / (q[1] - p[1]); P.push([lerp(p[0], q[0], t), lerp(p[2], q[2], t)]); } for (let i = 1; i < P.length; i++) { const [p, q] = [P[0], P[i]], c1 = p[0] * dz - p[1] * dx, c2 = q[0] * dz - q[1] * dx; if (c1 * c2 > 0 || c1 === c2) continue; const t = c1 / (c1 - c2); R = Math.max(R, lerp(p[0], q[0], t) * dx + lerp(p[1], q[1], t) * dz); } } return R; };
      const asli = Array.from({ length: BR }, (_, j) => Array.from({ length: N }, (_, i) => sinar((i / N) * 2 * Math.PI, lerp(bawah + 0.004, atas, j / (BR - 1))))), jatuh = asli.map((A) => A.slice()); for (let j = BR - 2; j >= 0; j--) jatuh[j] = jatuh[j].map((r, i) => Math.max(r, jatuh[j + 1][i] - 0.0012));
      for (let n = 0; n < 6; n++) { const L = jatuh.map((A) => A.slice()); for (let j = 0; j < BR - 1; j++) for (let i = 0; i < N; i++) jatuh[j][i] = (L[j][i] * 2 + L[j][(i + 1) % N] + L[j][(i + N - 1) % N] + L[Math.max(0, j - 1)][i] + L[j + 1][i]) / 6; }
      const petak = (G, s, y) => { const q = clamp((y - bawah) / (atas - bawah), 0, 1) * (BR - 1), k = Math.min(BR - 2, Math.floor(q)), i = Math.floor(s), f = s - i, g = (j) => lerp(G[j][i % N], G[j][(i + 1) % N], f); return lerp(g(k), g(k + 1), q - k); };
      for (const x of badan) { const y = x.p[1]; if (y > atas) continue; const s = sd(x), r = Math.hypot(x.p[0], x.p[2]), g = (petak(jatuh, s, y) - clamp(petak(asli, s, y) - r, 0, 0.012) - 0.016 * smooth((atas - 0.03 - y) / 0.05)) / Math.max(r, 0.02); x.p[0] *= lerp(1, g, smooth((atas - y) / 0.03)); x.p[2] *= lerp(1, g, smooth((atas - y) / 0.03)); if (y < bawah + 0.05) x.p[1] = lerp(bawah + 0.03, bawah + 0.05, (y - bawah) / 0.05); }
      // lapisan luar: satu lembar kain dari bawah dada sampai tepi jas, membelah di depan dengan sudut membulat
      const KJ = [180, 900, 20, 20], a0 = 0.1, am = 2 * Math.PI + 0.3; kotak(d, [KJ[0] - 4, KJ[1] - 4, KJ[2] + 8, KJ[3] + 8], () => kali(PUTIH, 0.985));
      const lembar = (u, v) => { const a = a0 - u * am, s = ((a / (2 * Math.PI)) % 1 + 2) % 1 * N, tepi = Math.min(u * am, (1 - u) * am), yb = bawah + 0.035 * (1 - smooth(tepi / 0.28)) ** 2, y = lerp(yb, atas, clamp(v, 0, 1)), r = petak(jatuh, s, y) + 0.0015 - 0.005 * clamp((u * am - 2 * Math.PI + 0.1) / 0.1, 0, 1) - 0.003 * smooth((v - 0.8) / 0.2); return [Math.sin(a) * r, y, Math.cos(a) * r]; };
      const B1 = badan.map((x) => [x.p.slice(), x.b]); permukaan(m, 1, 72, 16, lembar, KJ, (p) => B1.reduce((q, x) => { const e = Math.hypot(x[0][0] - p[0], x[0][1] - p[1], x[0][2] - p[2]); return e < q[0] ? [e, x[1]] : q; }, [9, null])[1].map((q) => [...q]), (u) => (u * am > 2 * Math.PI - 0.02 ? 190 : 255));
      jas.tri = [...jas.tri, ...m.bagian[1].slice(-72 * 16 * 6)];
    }
    { // kancing depan bundar yang menempel rata di permukaan perut
      const P = []; for (const k of kancing) { const V = [...new Set(k.tri)].map((i) => m.v[i]); if (berat(V[0], LENGAN) > 0.3) continue; const c = V.reduce((s, x) => add(s, mul(x.p, 1 / V.length)), [0, 0, 0]); if (!P.some((q) => Math.abs(q[1] - c[1]) < 0.02)) P.push(c); const B0 = new Set(k.tri); m.bagian[1] = m.bagian[1].filter((i) => !B0.has(i)); }
      for (const [x, y] of P) { const z = (a, b) => depan(m, jas.tri, x + a, y + b), e = 0.014, n = norm([(z(-e, 0) - z(e, 0)) / (2 * e), (z(0, -e) - z(0, e)) / (2 * e), 1]), sx = norm(cross([0, 1, 0], n)), sy = cross(n, sx), c = [x, y, z(0, 0)]; permukaan(m, 2, 16, 6, (u, v) => { const a = u * 2 * Math.PI, [r, t] = v < 0.5 ? [0.0125, -0.004 + v * 2 * 0.0085] : [0.0125 * (1 - (v - 0.5) * 2), 0.0045 + 0.0015 * (v - 0.5) * 2]; return add(c, add(add(mul(sx, Math.cos(a) * r), mul(sy, Math.sin(a) * r)), mul(n, t))); }, [KE[0], KE[1], 24, 24], (q) => [[J.hips, 128], [J.spine ?? J.hips, 127], [0, 0], [0, 0]]); }
    }
    tempelNama(m, jas, nama, papan);
    { // peci duduk pas: lebarnya mengikuti kepala di ketinggian pinggirannya
      const h = B.bindP[J.head], V = [...peci], y0 = Math.min(...V.map((x) => x.p[1])), c0 = [0, 1, 2].map((q) => V.reduce((s, x) => s + x.p[q], 0) / V.length), kpl = [...new Set(m.bagian[0])].map((i) => m.v[i]).filter((x) => berat(x, KEPALA) > 0.9 && !(Math.abs(x.p[0]) > 0.078 && x.p[1] < h[1] + 0.1)), yb = h[1] + 0.1, pg = kpl.filter((x) => Math.abs(x.p[1] - yb) < 0.02), zc = (Math.max(...pg.map((x) => x.p[2])) + Math.min(...pg.map((x) => x.p[2]))) / 2, R1 = lingkar(pg, zc);
      for (const x of V) { const dx = x.p[0] - c0[0], dz = x.p[2] - c0[2], a = Math.atan2(dx, dz), r = Math.hypot(dx, dz), rr = V.filter((q) => Math.abs(Math.atan2(Math.sin(Math.atan2(q.p[0] - c0[0], q.p[2] - c0[2]) - a), Math.cos(Math.atan2(q.p[0] - c0[0], q.p[2] - c0[2]) - a))) < 0.3).reduce((s, q) => Math.max(s, Math.hypot(q.p[0] - c0[0], q.p[2] - c0[2])), 0.01), k = (R1(a / (2 * Math.PI) + 1) + 0.002) / rr; x.q = [dx * k, yb + (x.p[1] - y0) * 0.92, zc + dz * k]; } for (const x of V) { x.p = x.q; delete x.q; }
    }
    m.lids = m.lids.map((q) => q * SK); if (Array.isArray(m.mouth)) m.mouth = m.mouth.map((q) => q * SK); return [m, d];
  },

  // Om Kades, kepala desa: kemeja batik cokelat emas di luar celana kain, peci, kacamata, kumis beruban, perut makmur
  async kades(C) {
    const m = baca('ketoprak'), mk = baca('kost'), lama = CHAR.ketoprak.body, baru = CHAR.kades.body, d = await C.buka('ketoprak');
    const L0 = buildRig(lama), yk = buildRig(CHAR.nasgor.body).bindP[J.head][1] - L0.bindP[J.head][1]; // letak wajah dihitung dengan ukuran Mas Wajan
    buang(m, 1, (k) => [216, 720].includes(k.tri.length) || k.tri.length < 60); // handuk, sarung, dan kancing lama
    const cari1 = (n) => komponen(m, 1).find((k) => k.tri.length === n), baju = cari1(4185), kerah = cari1(543), keliman = cari1(903), celana = cari1(3897), peci = cari1(468), sendal = komponen(m, 1).filter((k) => k.tri.length === 360);
    // --- wajah: kumis tebal beruban dan alis putih, pipi lebih segar
    cat(m, d, m.bagian[0], (p0, x, y, c) => {
      const p = [p0[0], p0[1] + yk, p0[2]], ax = Math.abs(p[0]), bulu = 0.8 + 0.4 * Math.abs(Math.sin(p[0] * 2100 + p[1] * 700) * Math.sin(p[1] * 1700 - p[2] * 900)); if (p[1] < 1.4) return null; let r = c;
      if (p[2] > 0.04 && ax < 0.05 && p[1] > 1.5 && p[1] < 1.59) r = campur(r, [196, 142, 104], clamp((46 - (r[0] - r[2])) / 24, 0, 1) * 0.95); // sisa janggut abu-abu bawaan
      r = campur(r, [210, 112, 84], 0.28 * (p[2] > 0.02 ? bump(ax, 0.042, 0.014) * bump(p[1], 1.572, 0.014) : 0)); r = campur(r, [168, 96, 80], 0.6 * (p[2] > 0.05 ? bump(p[0], 0, 0.021) * bump(p[1], 1.5405, 0.0075) : 0));
      const t = ax / 0.04, km = p[2] > 0.04 && ax < 0.04 ? clamp((0.0078 * Math.sqrt(Math.max(0, 1 - t ** 3.2)) * (ax < 0.003 ? 0.65 + ax * 120 : 1) - Math.abs(p[1] - (1.5605 - 0.007 * t ** 2))) / 0.0018 + 0.5, 0, 1) : 0;
      const s = (ax - 0.014) / 0.043, al = p[2] > 0.03 && s > 0 && s < 1 ? clamp((0.0052 * (1 - s * 0.55) * Math.min(1, s * 6 + 0.5) - Math.abs(p[1] - (1.623 + 0.008 * Math.sin(Math.min(1, s * 0.9 + 0.05) * Math.PI)))) / 0.0014 + 0.4, 0, 1) : 0;
      return campur(r, kali([198, 194, 188], bulu), Math.max(km, al * 0.9));
    });
    // --- kemeja batik: bunga kawung emas di atas cokelat tua, garis sogan, kancing
    const SH = [Math.sin(ARM_BIND), -Math.cos(ARM_BIND)], bahu = L0.bindP[J.armR], tl = (p) => (Math.abs(p[0]) - bahu[0]) * SH[0] + (p[1] - bahu[1]) * SH[1], tn = (p) => (Math.abs(p[0]) - bahu[0]) * SH[1] - (p[1] - bahu[1]) * SH[0]; let ujung = 0; for (const i of baju.tri) if (berat(m.v[i], LENGAN) > 0.95) ujung = Math.max(ujung, tl(m.v[i].asal));
    const TUA = [66, 30, 16], SOGAN = [132, 66, 26], EMAS = [236, 178, 84], KREM = [250, 226, 168];
    const batik = (a, b) => { const P = 0.058, q = a / P, w = b / P, u = q - Math.floor(q) - 0.5, v = w - Math.floor(w) - 0.5, X = (u + v) * Math.SQRT1_2, Y = (u - v) * Math.SQRT1_2; let r = TUA, k = 0; // empat kelopak menyilang tiap petak
      for (const [x, y] of [[X, Y], [Y, X]]) { const e = Math.hypot((Math.abs(x) - 0.33) / 0.27, y / 0.15); if (e < 1) { k = 1; r = e > 0.78 ? SOGAN : Math.abs(y) < 0.018 ? SOGAN : campur(KREM, EMAS, e * 1.3); } } if (!k) { const c0 = Math.hypot(u, v), tepi = Math.hypot(Math.abs(u) - 0.5, v), atas = Math.hypot(u, Math.abs(v) - 0.5); if (c0 < 0.07) r = KREM; else if (tepi < 0.1 || atas < 0.1) r = tepi < 0.05 || atas < 0.05 ? EMAS : SOGAN; } return r; };
    cat(m, d, [...baju.tri, ...kerah.tri, ...keliman.tri], (p, x, y, c, v) => {
      const ln = berat(v, LENGAN) > 0.5, s = tl(p); let r = ln ? batik(s, Math.atan2(p[2], tn(p)) * 0.06) : batik(Math.abs(Math.atan2(p[0], p[2] + 0.02)) * 0.15 + 0.01, p[1]); // motif kiri dan kanan bertemu di depan
      if (!ln && p[1] < 0.886) r = p[1] < 0.875 ? TUA : EMAS; if (ln && s > ujung - 0.016) r = s > ujung - 0.005 ? TUA : EMAS; if (p[1] > L0.bindP[J.neck][1] - 0.006) r = TUA;
      if (!ln && p[2] > 0.02 && p[1] < 1.42) { const g = Math.abs(p[0]); if (g < 0.014) r = campur(TUA, SOGAN, 0.5 + 0.5 * Math.sin(p[1] * 900) * 0.2); if (Math.abs(g - 0.014) < 0.0016) r = EMAS; for (let y0 = 1.0; y0 < 1.4; y0 += 0.062) if (Math.hypot(p[0], p[1] - y0) < 0.0066) r = KREM; }
      return kali(r, 0.94 + 0.1 * Math.sin(x * 1.9) * Math.sin(y * 2.2));
    });
    // celana kain hitam kecokelatan, peci beludru, sandal kulit
    const lc = terang(rata(d, celana.u0[0] * T + 30, (1 - celana.u1[1]) * T + 60, celana.u0[0] * T + 90, (1 - celana.u1[1]) * T + 200)); cat(m, d, celana.tri, (p, x, y, c) => kali([58, 50, 48], clamp(terang(c) / lc, 0.6, 1.5)));
    cat(m, d, peci.tri, (p, x, y) => kali([26, 25, 32], 0.85 + 0.35 * Math.abs(Math.sin(x * 1.7) * Math.sin(y * 1.3)))); cat(m, d, sendal.flatMap((k) => k.tri), (p, x, y, c) => kali([122, 74, 38], 0.8 + terang(c)));
    // kacamata dari Mas Irit, bingkai dipertebal warna
    const KM = [600, 800, 20, 20], kaca = new Set(komponen(mk, 2).filter((k) => k.tri.length === 198 || k.tri.length === 864).flatMap((k) => salin(m, 2, mk, k, CHAR.kost.body, lama, KM))); kotak(d, [KM[0] - 4, KM[1] - 4, KM[2] + 8, KM[3] + 8], () => [70, 40, 22]);
    // --- bentuk: perut buncit, lengan berisi, wajah bulat
    const kainBaju = new Set([...baju.tri, ...keliman.tri].map((i) => m.v[i])), tulisan = new Set(m.bagian[3].map((i) => m.v[i]));
    const B = bentuk(m, lama, baru, (p, x, R) => {
      const kl = kaca.has(x) ? 0 : berat(x, KEPALA), ln = berat(x, LENGAN), h = R.bindP[J.head], bd = kaca.has(x) ? 0 : 1 - kl - ln, y = p[1]; p = tebal(p, x, R, { pinggang: 0.27, dadaX: 0.06, perut: 1.5, punggung: 0.1, dadaZ: 0.16 }, bd);
      if (tulisan.has(x)) p[2] -= 0.006;
      p = anggota(p, x, R, [['arm', 'fore', 1.14], ['fore', 'hand', 1.1], ['thigh', 'shin', 1.08], ['shin', 'foot', 1.04]]);
      if (kl > 0.02) { const Y = p[1] - h[1] + L0.bindP[J.head][1] + yk, o = p.slice(), pipi = bump(Y, 1.552, 0.032), dagu = bump(Y, 1.5, 0.02), dpn = smooth((p[2] + 0.03) / 0.1), nh = bump(p[0], 0, 0.016) * bump(Y, 1.573, 0.012) * smooth((p[2] - 0.075) / 0.03); if (Y < 1.64) { o[0] *= 1 + 0.1 * pipi + 0.12 * dagu; o[2] += (0.006 * pipi * smooth(Math.abs(p[0]) / 0.03) + 0.006 * dagu) * dpn; } o[0] += p[0] * 0.34 * nh; o[2] += 0.005 * nh; p = p.map((q, k) => lerp(q, o[k], kl)); }
      return p;
    });
    { // ujung kemeja jatuh di luar celana: dilonggarkan melewati pinggang dan pantat; celana di balik kemeja tidak digambar
      const H = B.bindP[J.hips][1], sudut = (x) => Math.atan2(x.p[0], x.p[2]) / (2 * Math.PI) + 1, jari = (x) => Math.hypot(x.p[0], x.p[2]), bw = [...kainBaju].filter((x) => berat(x, LENGAN) < 0.3 && x.p[1] < H + 0.16), cl = lingkar([...new Set(celana.tri)].map((i) => m.v[i]).filter((x) => x.p[1] > H - 0.14), 0), N = 36, kecil = Array(N).fill(9);
      for (const x of bw) if (x.p[1] < H + 0.02) { const k = Math.floor(sudut(x) * N) % N; for (const q of [k, (k + 1) % N, (k + N - 1) % N]) kecil[q] = Math.min(kecil[q], jari(x)); }
      for (const x of bw) { const u = sudut(x), q = u * N - 0.5, i = Math.floor(q), a = lerp(kecil[i % N], kecil[(i + 1) % N], q - i), r = jari(x), t = smooth((H + 0.14 - x.p[1]) / 0.14), g = Math.max(0, cl(u) + 0.008 - a) * t; x.p = [x.p[0] * (1 + g / r), x.p[1] - 0.025 * t, x.p[2] * (1 + g / r)]; }
      const PAHA = S('thighR', 'thighL', 'shinR', 'shinL', 'cloth'); for (const x of kainBaju) x.b = x.b.map(([b, w]) => [PAHA.has(b) ? J.hips : b, w]); // kain tidak terbelah mengikuti paha
      const L = new Set(); for (let i = 0; i < celana.tri.length; i += 3) if (celana.tri.slice(i, i + 3).every((k) => m.v[k].p[1] > H - 0.03)) L.add(celana.tri.slice(i, i + 3).join()); m.bagian[1] = m.bagian[1].filter((_, i, A) => { const q = i - (i % 3); return !L.has(A.slice(q, q + 3).join()); });
    }
    utuh(m, 1.33); { const h = B.bindP[J.head]; for (const x of kaca) x.p = [x.p[0] * 0.91, x.p[1], x.p[2] < h[2] + 0.05 ? x.p[2] : x.p[2] + 0.002]; } return [m, d];
  },

  // Bang Lori, sopir truk Dapur Gizi: kemeja flanel merah, jin, sepatu bot, topi sopir, handuk di leher, jambang tebal
  async lori(C) {
    const m = baca('petani'), lama = CHAR.petani.body, baru = CHAR.lori.body, d = await C.buka('petani'), muka = await C.buka('sultan'), jin = await C.buka('preman'), mj = baca('preman'), mh = baca('ketoprak');
    const L0 = buildRig(lama), yk = buildRig(CHAR.nasgor.body).bindP[J.head][1] - L0.bindP[J.head][1]; // letak wajah dihitung dengan ukuran Mas Wajan
    buang(m, 1, (k) => k.tri.length === 900); // caping
    const baju = komponen(m, 1).find((k) => k.tri.length === 5958), celana = komponen(m, 1).find((k) => k.tri.length === 3900), celanaJ = komponen(mj, 1).find((k) => k.tri.length === 3900 && k.lo[1] < 0.2), bot = komponen(m, 2).filter((k) => k.hi[1] < 0.5);
    // --- cat
    const wj = [0.0022, 0.5882, 0.3572, 0.998], ws = [0.0022, 0.5726, 0.3729, 0.9979], TW = [190, 134, 98], a1 = rata(muka, 60, 60, 110, 330), a2 = rata(d, 400, 60, 460, 110), f1 = TW.map((x, q) => x / a1[q]), f2 = TW.map((x, q) => x / a2[q]), RB = [30, 23, 20];
    cat(m, d, m.bagian[0], (p0, x, y, c) => {
      const p = [p0[0], p0[1] + yk, p0[2]], u = (x + 0.5) / T, v = 1 - (y + 0.5) / T; if (u > wj[2] + 0.004 || v < wj[1] - 0.004) return c.map((q, k) => q * f2[k]);
      const X = lerp(ws[0], ws[2], (u - wj[0]) / (wj[2] - wj[0])) * T - 0.5, Y = (1 - lerp(ws[1], ws[3], (v - wj[1]) / (wj[3] - wj[1]))) * T - 0.5; let r = ambil(muka, X, Y).map((q, k) => q * f1[k]); const ax = Math.abs(p[0]), bulu = 0.7 + 0.6 * Math.abs(Math.sin(p[0] * 2100 + p[1] * 700) * Math.sin(p[1] * 1700 - p[2] * 900));
      if (p[1] > 1.612 && p[1] < 1.64 && ax < 0.06 && p[2] > 0.03) r = campur(r, TW, (0.62 - terang(r)) * 5); // alis tipis bawaan dihapus
      r = campur(r, [198, 108, 78], 0.3 * (p[2] > 0.02 ? bump(ax, 0.042, 0.014) * bump(p[1], 1.572, 0.014) : 0) + 0.25 * (p[2] > 0.085 ? bump(p[0], 0, 0.012) * bump(p[1], 1.572, 0.01) : 0)); // terbakar matahari
      r = campur(r, [150, 88, 74], 0.6 * (p[2] > 0.05 ? bump(p[0], 0, 0.022) * bump(p[1], 1.541, 0.008) : 0));
      // jambang: dari depan telinga turun menyusur rahang; dagu dan pipi bawah berbayang janggut pendek
      const rahang = 1.497 + 0.05 * smooth((ax - 0.03) / 0.05), janggut = p[2] > -0.02 && p[1] < 1.556 ? smooth((1.552 - p[1]) / 0.02) * smooth((p[2] + 0.02) / 0.03) * smooth((p[1] - 1.462) / 0.012) * (1 - 0.85 * bump(p[0], 0, 0.024) * bump(p[1], 1.541, 0.011)) : 0; r = campur(r, kali([58, 44, 38], bulu), 0.5 * janggut);
      const jb = ax > 0.05 && p[1] < 1.64 && p[1] > 1.512 ? smooth((p[2] - (0.0 + 0.012 * smooth((1.58 - p[1]) / 0.06))) / 0.005) * smooth((0.034 + 0.03 * smooth((1.565 - p[1]) / 0.045) - p[2]) / 0.006) * smooth((p[1] - 1.512) / 0.01) : 0;
      const t = ax / 0.043, km = p[2] > 0.04 && ax < 0.043 ? clamp((0.0088 * Math.sqrt(Math.max(0, 1 - t ** 3)) * (ax < 0.003 ? 0.6 + ax * 130 : 1) - Math.abs(p[1] - (1.5615 - 0.0135 * t ** 2.2))) / 0.0018 + 0.5, 0, 1) : 0; // kumis tebal menurun
      const s = (ax - 0.013) / 0.045, al = p[2] > 0.03 && s > 0 && s < 1 ? clamp((0.0056 * (1 - s * 0.6) * Math.min(1, s * 6 + 0.5) - Math.abs(p[1] - (1.622 + 0.007 * Math.sin(Math.min(1, s * 0.9 + 0.05) * Math.PI)))) / 0.0014 + 0.4, 0, 1) : 0;
      return campur(r, kali(RB, bulu * 1.15), Math.max(jb * 0.95, km, al * 0.95));
    });
    // kemeja flanel kotak-kotak merah: garis mengikuti badan dan lengan
    const SH = [Math.sin(ARM_BIND), -Math.cos(ARM_BIND)], bahu = L0.bindP[J.armR], tl = (p) => (Math.abs(p[0]) - bahu[0]) * SH[0] + (p[1] - bahu[1]) * SH[1], tn = (p) => (Math.abs(p[0]) - bahu[0]) * SH[1] - (p[1] - bahu[1]) * SH[0];
    const kotakkain = (a, b) => { const P = 0.062, w = (q, x0, l) => { const k = (((q / P) % 1) + 1) % 1; return k > x0 && k < x0 + l; }, h = [0, 0, 0].map((_, i) => [188, 38, 32][i]); let r = h; const A = w(a, 0.1, 0.42), B = w(b, 0.1, 0.42); if (A) r = campur(r, [26, 22, 26], 0.55); if (B) r = campur(r, [26, 22, 26], 0.55); if (w(a, 0.74, 0.07) || w(b, 0.74, 0.07)) r = campur(r, [240, 214, 150], 0.6); return r; };
    cat(m, d, baju.tri, (p, x, y, c, v) => { const ln = berat(v, LENGAN) > 0.5, r = ln ? kotakkain(tl(p), Math.atan2(p[2], tn(p)) * 0.062) : kotakkain(Math.atan2(p[0], p[2] + 0.02) * 0.155, p[1]); return kali(r, 0.95 + 0.1 * Math.sin(x * 2.1) * Math.sin(y * 2.3)); });
    cat(m, d, celana.tri, (p, x, y) => { const u = ((x + 0.5) / T - celana.u0[0]) / (celana.u1[0] - celana.u0[0]), w = (1 - (y + 0.5) / T - celana.u0[1]) / (celana.u1[1] - celana.u0[1]); const r = ambil(jin, lerp(celanaJ.u0[0], celanaJ.u1[0], u) * T - 0.5, (1 - lerp(celanaJ.u0[1], celanaJ.u1[1], w)) * T - 0.5); return kali(campur(r, [78, 112, 150], smooth((0.3 - terang(r)) / 0.12) + smooth((r[0] - r[2]) / 20)), 0.8); });
    const tb = bot.flatMap((k) => k.tri), lb = terang(rata(d, bot[0].u0[0] * T + 12, (1 - bot[0].u1[1]) * T + 12, bot[0].u1[0] * T - 12, (1 - bot[0].u0[1]) * T - 12)); cat(m, d, tb, (p, x, y, c) => { const l = clamp(terang(c) / lb, 0.6, 1.35); return kali(campur([44, 34, 28], [128, 82, 46], smooth((p[1] - 0.012) / 0.05)), l * (p[1] > 0.285 ? 0.7 : 1)); });
    cat(m, d, m.bagian[4], (p, x, y, c) => kali([52, 40, 34], 0.4 + terang(c) * 1.3));
    // handuk leher dari Bang Ulek
    const hd = komponen(mh, 1).filter((k) => k.tri.length === 216), KH = [[700, 852, 72, 168], [782, 852, 72, 168], [440, 962, 236, 56]], kainHanduk = new Set(hd.flatMap((k, i) => salin(m, 1, mh, k, CHAR.ketoprak.body, lama, KH[i])));
    for (const [i, k] of KH.entries()) await C.gambar(d, k, i < 2 ? `g.fillStyle='#f6f4ec';g.fillRect(0,0,w,h);for(let i=0;i<900;i++){g.fillStyle='rgba(120,120,110,'+Math.random()*.10+')';g.fillRect(Math.random()*w,Math.random()*h,2,2)}g.fillStyle='#2456b8';g.fillRect(0,h-26,w,7);g.fillRect(0,h-14,w,4);g.save();g.translate(w/2,(h-34)/2);g.rotate(${i ? '' : '-'}Math.PI/2);g.fillStyle='#d8281e';g.textAlign='center';g.textBaseline='middle';g.font='bold 21px Impact, sans-serif';g.scale(-1,1);g.fillText('SELAMAT PAGI',0,2,128);g.restore()` : `g.fillStyle='#f6f4ec';g.fillRect(0,0,w,h);for(let i=0;i<900;i++){g.fillStyle='rgba(120,120,110,'+Math.random()*.10+')';g.fillRect(Math.random()*w,Math.random()*h,2,2)}`);
    // --- bentuk
    const kainBaju = new Set(baju.tri.map((i) => m.v[i])), tulisan = new Set(m.bagian[3].map((i) => m.v[i]));
    const B = bentuk(m, lama, baru, (p, x, R) => {
      const kl = berat(x, KEPALA), ln = berat(x, LENGAN), h = R.bindP[J.head], bd = 1 - kl - ln; p = tebal(p, x, R, { pinggang: 0.25, dadaX: 0.12, perut: 0.68, punggung: 0.12, dadaZ: 0.13 }, bd);
      if (kainBaju.has(x)) p = add(p, mul([x.n[0], 0, x.n[2]], 0.012 * bd * bump(p[1], R.bindP[J.hips][1], 0.06))); if (kainHanduk.has(x)) p = add(p, mul([x.n[0], 0, x.n[2]], 0.006)); if (tulisan.has(x)) p[2] -= 0.006;
      p = anggota(p, x, R, [['arm', 'fore', 1.3], ['fore', 'hand', 1.28], ['hand', 'fing', 1.1], ['thigh', 'shin', 1.14], ['shin', 'foot', 1.12]]);
      if (kl > 0.02) { // rahang persegi, leher tebal, hidung besar
        const Y = p[1] - h[1] + L0.bindP[J.head][1] + yk, o = p.slice(), rh = bump(Y, 1.512, 0.028), dpn = smooth((p[2] + 0.03) / 0.1); o[0] *= 1.04 + 0.14 * rh + 0.07 * bump(Y, 1.56, 0.03); o[2] += 0.006 * rh * dpn; if (p[2] < 0) o[2] *= 1.04;
        const nh = bump(p[0], 0, 0.016) * bump(Y, 1.573, 0.012) * smooth((p[2] - 0.075) / 0.03); o[0] += p[0] * 0.38 * nh; o[2] += 0.006 * nh; const al = bump(Math.abs(p[0]), 0.018, 0.012) * bump(Y, 1.622, 0.009) * dpn; o[2] += 0.003 * al; p = p.map((q, k) => lerp(q, o[k], kl)); }
      return p;
    });
    utuh(m, 1.33); const lp = B.bindP[J.neck][1]; for (const x of kainHanduk) if (x.p[2] > 0.03 && x.p[1] < lp) { const z = depan(m, baju.tri, x.p[0], x.p[1]); if (z > -1) x.p[2] = lerp(x.p[2], z + 0.012, smooth((lp - x.p[1]) / 0.05)); } // handuk jatuh mengikuti dada
    { // kain handuk bergerak persis seperti baju di bawahnya, dan rompi tim lewat di atas handuk
      const vb = [...kainBaju], dekat = (p) => { let a = null, j = 9; for (const q of vb) { const e = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2; if (e < j) { j = e; a = q; } } return a; }, th = []; for (let i = 0; i < m.bagian[1].length; i += 3) { const t = m.bagian[1].slice(i, i + 3); if (t.every((k) => kainHanduk.has(m.v[k]))) th.push(...t); }
      const rompi = [...new Set(m.bagian[5])].map((i) => m.v[i]), r = 0.022; for (const x of [...kainHanduk, ...rompi]) if (x.p[1] < lp + 0.02) x.b = dekat(x.p).b.map((q) => q.slice());
      for (const x of rompi) if (x.p[2] > 0) { let z = -9; for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) z = Math.max(z, depan(m, th, x.p[0] + a, x.p[1] + b)); if (z > -1) x.p[2] = Math.max(x.p[2], z + 0.009); }
    }
    // --- topi sopir: panel depan putih bertulisan, belakang jaring biru, lidah melengkung
    const h = B.bindP[J.head], y0 = 1.642 - buildRig(CHAR.nasgor.body).bindP[J.head][1] + h[1], zc = -0.006, miring = (z) => (z - 0.02) * 0.2, kpl = [...new Set([...m.bagian[0], ...m.bagian[4]])].map((i) => m.v[i]).filter((v) => berat(v, KEPALA) > 0.9 && v.p[1] > y0 - 0.012 + miring(v.p[2])), rk = lingkar(kpl, zc), atas = Math.max(...kpl.map((v) => v.p[1])) + 0.016;
    const kubah = (a, v, k = 1) => { const e = (v * Math.PI) / 2, u = a / (2 * Math.PI), f = bump(a, 0, 0.62), r = Math.max(0.0004, (rk(u) + 0.002) * Math.cos(e) ** 0.62 * k * (1 + 0.1 * f * Math.sin(e * 2))), z = Math.cos(a) * r + zc; return [Math.sin(a) * r, y0 + (atas - y0) * Math.sin(e) ** 0.92 + 0.02 * f * Math.sin(e * 1.6) * Math.cos(e * 0.8) + miring(z) * Math.cos(e), z]; }; let kk = 1;
    for (const v of kpl) { const a = Math.atan2(v.p[0], v.p[2] - zc), r = Math.hypot(v.p[0], v.p[2] - zc); for (let t = 0; t < 1; t += 0.05) { const q = kubah(a, t); if (q[1] > v.p[1] - 0.004) { kk = Math.max(kk, Math.min(1.12, (r + 0.004) / Math.hypot(q[0], q[2] - zc))); break; } } }
    const KT = [262, 852, 420, 96], KL = [262, 962, 160, 56]; permukaan(m, 1, 56, 14, (u, v) => kubah((u - 0.5) * 2 * Math.PI, Math.min(v, 0.9995), kk), KT, satu('head'), (u, v) => 225 + 30 * v);
    permukaan(m, 1, 28, 16, (u, v) => { const a = (u - 0.5) * 2.3, q = kubah(a, 0.015, kk), t = v < 0.47 ? v / 0.47 : v > 0.53 ? (1 - v) / 0.47 : 1, b = v < 0.5 ? -0.0035 : 0.0025, l = 0.082 * Math.max(0, Math.cos(a * 1.33)) ** 0.55; return [q[0] * (0.97 + 0.05 * t), q[1] + 0.004 + b * (v > 0.47 && v < 0.53 ? 0 : 1) - 0.024 * (a / 1.15) ** 2 * t - 0.016 * t * t, q[2] * (t ? 1 : 0.985) + l * t]; }, KL, satu('head'), (u, v) => (v < 0.5 ? 150 : 245));
    permukaan(m, 1, 10, 5, (u, v) => { const a = u * 2 * Math.PI, e = (v * Math.PI) / 2; return [Math.sin(a) * 0.009 * Math.cos(e), atas - 0.001 + 0.007 * Math.sin(e), zc + Math.cos(a) * 0.009 * Math.cos(e)]; }, [KL[0] + 8, KL[1] + 8, 20, 20], satu('head'));
    await C.gambar(d, KT, `g.fillStyle='#17315f';g.fillRect(0,0,w,h);for(let y=0;y<h;y+=5)for(let x=(y%10?2:0);x<w;x+=5){g.fillStyle='rgba(5,10,30,.55)';g.fillRect(x,y,3,3)}const a=w*.33,b=w*.67;g.fillStyle='#f4f1e6';g.beginPath();g.moveTo(a,h);g.lineTo(w*.375,0);g.lineTo(w*.625,0);g.lineTo(b,h);g.fill();g.fillStyle='#c8352b';g.fillRect(a,h-9,b-a,9);g.textAlign='center';g.textBaseline='middle';g.font='46px Impact, sans-serif';g.lineWidth=7;g.lineJoin='round';g.strokeStyle='#17315f';g.save();g.translate(w/2,h*.62);g.scale(-1,1);g.strokeText('LORI',0,0);g.fillStyle='#ffc72e';g.fillText('LORI',0,0);g.restore();g.fillStyle='#17315f';g.fillRect(0,h-4,a,4);g.fillRect(b,h-4,w-b,4)`);
    await C.gambar(d, KL, `g.fillStyle='#1b3a72';g.fillRect(0,0,w,h);g.strokeStyle='rgba(255,255,255,.35)';g.setLineDash([4,3]);for(const y of [8,15,22]){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}`);
    m.bagian[4] = m.bagian[4].filter((_, i, L) => { const q = i - (i % 3); return [0, 1, 2].every((k) => { const v = m.v[L[q + k]].p; return v[1] < y0 + 0.012 + miring(v[2]); }); });
    return [m, d];
  },

  // Kang Koki, juru masak Dapur Gizi: badan dan celana Mas Wajan, wajah bulat ramah berkumis melintir, topi koki tinggi, celemek hijau
  async koki(C) {
    const m = baca('nasgor'), lama = CHAR.nasgor.body, baru = CHAR.koki.body, d = await C.buka('nasgor'), muka = await C.buka('sultan'), kaos = await C.buka('kost'), mk = baca('kost');
    buang(m, 1, (k) => k.lo[1] > 1.64); buang(m, 3, (k) => k.hi[1] < 1); // ikat kepala, dan tulisan di saku yang selalu terlipat paha
    for (const i of new Set(m.bagian[3])) m.v[i].uv[1] = m.v[i].uv[1] * 2 - 1; // tinggal satu baris tulisan
    const baju = komponen(m, 1).find((k) => k.tri.length === 4500), celana = komponen(m, 1).find((k) => k.tri.length === 3897), celemek = komponen(m, 1).find((k) => k.tri.length === 1920), bajuK = komponen(mk, 1).find((k) => k.tri.length === 4500);
    // --- cat (memakai bentuk asal Mas Wajan)
    const kulit = m.bagian[0], wj = [0.0022, 0.5882, 0.3572, 0.998], ws = [0.0022, 0.5726, 0.3729, 0.9979], TW = [214, 160, 122]; // warna kulit
    const a1 = kali(rata(muka, 60, 60, 110, 330), 1), a2 = rata(d, 700, 60, 760, 110), f1 = TW.map((x, q) => x / a1[q]), f2 = TW.map((x, q) => x / a2[q]);
    const kumis = (p) => { const x = Math.abs(p[0]); if (p[2] < 0.04 || x > 0.058) return 0; const t = x / 0.056, yc = 1.5605 - 0.0085 * Math.sin(Math.min(1, t * 1.35) * Math.PI) * 0.9 + 0.024 * Math.max(0, t - 0.55) ** 1.5 * 2.2, h = 0.0068 * Math.sqrt(Math.max(0, 1 - t ** 2.4)) * (x < 0.004 ? 0.55 + x * 110 : 1) + 0.0006; return clamp((h - Math.abs(p[1] - yc)) / 0.0016 + 0.5, 0, 1); };
    const alis = (p) => { const x = Math.abs(p[0]); if (p[2] < 0.03 || x < 0.015 || x > 0.056) return 0; const t = (x - 0.015) / 0.041, yc = 1.6235 + 0.0075 * Math.sin(Math.min(1, t * 0.95 + 0.08) * Math.PI) - 0.002 * t, h = 0.0036 * (1 - t * 0.75) * Math.min(1, t * 6 + 0.4); return clamp((h - Math.abs(p[1] - yc)) / 0.0014 + 0.4, 0, 1); };
    cat(m, d, kulit, (p, x, y, c) => {
      const u = (x + 0.5) / T, v = 1 - (y + 0.5) / T; if (u > wj[2] + 0.004 || v < wj[1] - 0.004) return c.map((q, k) => q * f2[k]);
      const X = lerp(ws[0], ws[2], (u - wj[0]) / (wj[2] - wj[0])) * T - 0.5, Y = (1 - lerp(ws[1], ws[3], (v - wj[1]) / (wj[3] - wj[1]))) * T - 0.5; let r = ambil(muka, X, Y).map((q, k) => q * f1[k]);
      if (p[1] > 1.612 && p[1] < 1.64 && Math.abs(p[0]) < 0.06 && p[2] > 0.03) { const l = terang(r), dasar = kali(TW, 1.02); r = campur(r, dasar, (0.62 - l) * 5); } // alis tipis bawaan dihapus
      const pipi = p[2] > 0.02 ? bump(Math.abs(p[0]), 0.042, 0.014) * bump(p[1], 1.572, 0.014) : 0, hidung = p[2] > 0.085 ? bump(p[0], 0, 0.012) * bump(p[1], 1.572, 0.01) : 0; r = campur(r, [222, 118, 96], 0.42 * pipi + 0.3 * hidung);
      const bibir = p[2] > 0.05 ? bump(p[0], 0, 0.022) * bump(p[1], 1.541, 0.008) : 0; r = campur(r, [186, 118, 96], 0.6 * bibir); const bulu = 0.75 + 0.5 * Math.abs(Math.sin(p[0] * 1900 + p[1] * 400)); r = campur(r, kali([38, 27, 22], bulu), Math.max(kumis(p), alis(p) * 0.92)); return r;
    });
    const SH = [Math.sin(ARM_BIND), -Math.cos(ARM_BIND)], bahu = buildRig(lama).bindP[J.armR], tl = (p) => (Math.abs(p[0]) - bahu[0]) * SH[0] + (p[1] - bahu[1]) * SH[1]; let ujung = 0; for (const i of baju.tri) if (berat(m.v[i], LENGAN) > 0.95) ujung = Math.max(ujung, tl(m.v[i].asal));
    const HIJAU = hex('#1d8a4a'), HIJAUT = hex('#0f5a2e'), PUTIH = [246, 246, 242];
    cat(m, d, baju.tri, (p, x, y, c, v) => { // jas koki putih: lipatan kain, kancing dua baris, pinggiran lengan hijau
      const u = ((x + 0.5) / T - baju.u0[0]) / (baju.u1[0] - baju.u0[0]), w = (1 - (y + 0.5) / T - baju.u0[1]) / (baju.u1[1] - baju.u0[1]), l = terang(ambil(kaos, lerp(bajuK.u0[0], bajuK.u1[0], u) * T - 0.5, (1 - lerp(bajuK.u0[1], bajuK.u1[1], w)) * T - 0.5)); let r = kali(PUTIH, clamp(1 + (l - 0.545) * 1.5, 0.62, 1.03));
      const s = tl(p); if (berat(v, LENGAN) > 0.6 && s > ujung - 0.045) { r = kali(r, 0.985); if (s > ujung - 0.02 || (s < ujung - 0.038 && s > ujung - 0.045)) r = kali(HIJAU, clamp(0.6 + l * 0.75, 0.5, 1.1)); return r; }
      if (p[2] > 0.03 && p[1] > 1.12) { const g = Math.abs(p[0] - 0.052 - (p[1] - 1.3) * 0.12); if (g < 0.0016) r = kali(r, 0.72); for (const y0 of [1.29, 1.345, 1.4]) for (const x0 of [-0.034, 0.034]) { const e = Math.hypot(p[0] - x0, p[1] - y0); if (e < 0.0098) r = e < 0.0074 ? kali(HIJAUT, e < 0.0025 ? 1.6 : 1) : kali(r, 0.74); } }
      return r;
    });
    const lc = rata(d, celemek.u0[0] * T + 90, (1 - celemek.u1[1]) * T + 60, celemek.u1[0] * T - 90, (1 - celemek.u0[1]) * T - 200), tali = komponen(m, 1).filter((k) => k.tri.length === 48).flatMap((k) => k.tri), pita = komponen(m, 1).filter((k) => k.tri.length === 132).flatMap((k) => k.tri);
    cat(m, d, [...celemek.tri, ...tali, ...pita], (p, x, y, c) => { const l = clamp(c[0] / lc[0], 0.35, 1.25), pinggir = c[0] < lc[0] * 0.86; return pinggir ? kali(HIJAUT, clamp(l * 1.25, 0.6, 1.2)) : kali(HIJAU, l); });
    const rc = terang(rata(d, celana.u0[0] * T + 25, (1 - celana.u1[1]) * T + 60, celana.u0[0] * T + 90, (1 - celana.u1[1]) * T + 200));
    cat(m, d, celana.tri, (p, x, y, c) => { const l = clamp(terang(c) / rc, 0.45, 1.35), a = Math.floor(x / 5) % 2, b = Math.floor(y / 5) % 2; return kali(a && b ? [40, 42, 46] : a || b ? [126, 128, 132] : [214, 214, 210], l); }); // kotak-kotak khas dapur
    cat(m, d, m.bagian[2].filter((_, i, L) => { const q = i - (i % 3); return m.v[L[q]].asal[1] < 0.12 && m.v[L[q]].uv[1] > 0.6; }), (p, x, y, c) => kali([58, 60, 66], 0.35 + terang(c) * 0.9)); // sepatu dapur hitam
    // --- bentuk
    const kainBaju = new Set(baju.tri.map((i) => m.v[i])), kainDepan = new Set(celemek.tri.map((i) => m.v[i]));
    const B = bentuk(m, lama, baru, (p, x, R) => {
      const kl = berat(x, KEPALA), ln = berat(x, LENGAN), h = R.bindP[J.head], bd = 1 - kl - ln, y = p[1]; p = tebal(p, x, R, { pinggang: 0.17, dadaX: 0.05, perut: 0.42, punggung: 0.12, dadaZ: 0.07 }, bd);
      if (kainBaju.has(x)) p = add(p, mul([x.n[0], 0, x.n[2]], 0.009 * bd * bump(y, R.bindP[J.hips][1], 0.05))); // ujung baju di luar pinggang celana
      if (kainDepan.has(x)) p = add(p, [0, 0, 0.035 * smooth((R.bindP[J.hips][1] + 0.06 - y) / 0.18)]); // bagian bawah celemek lebih longgar dari paha
      p = anggota(p, x, R, [['arm', 'fore', 1.13], ['fore', 'hand', 1.1], ['thigh', 'shin', 1.03], ['shin', 'foot', 1.06]]);
      if (kl > 0.02) { // wajah: pipi tembam, rahang lebar, hidung besar, sudut mulut naik
        const Y = p[1] - h[1] + buildRigLama[J.head][1], o = p.slice(), pipi = bump(Y, 1.55, 0.034), dagu = bump(Y, 1.497, 0.02), dpn = smooth((p[2] + 0.03) / 0.1);
        o[0] *= 1 + 0.17 * pipi + 0.16 * dagu + 0.04; o[2] += (0.008 * pipi * smooth(Math.abs(p[0]) / 0.03) + 0.007 * dagu) * dpn; o[1] -= 0.004 * dagu; if (p[2] < 0) o[2] *= 1.04;
        const nh = bump(p[0], 0, 0.015) * bump(Y, 1.571, 0.011) * smooth((p[2] - 0.075) / 0.03); o[0] += p[0] * 0.42 * nh; o[2] += 0.007 * nh; o[1] -= 0.001 * nh;
        const sm = bump(Math.abs(p[0]), 0.026, 0.009) * bump(Y, 1.543, 0.008) * dpn; o[1] += 0.0045 * sm; o[0] += Math.sign(p[0]) * 0.003 * sm;
        const al = bump(Math.abs(p[0]), 0.016, 0.01) * bump(Y, 1.622, 0.009) * dpn; o[1] += 0.0035 * al;
        p = p.map((q, k) => lerp(q, o[k], kl));
      }
      return p;
    });
    // tulisan ditempel tepat di permukaan celemek, tidak ikut masuk ke lipatannya
    for (const i of new Set(m.bagian[3])) { const x = m.v[i]; let z = -9; for (let t = 0; t < celemek.tri.length; t += 3) { const [a, b, c] = [0, 1, 2].map((q) => m.v[celemek.tri[t + q]].p), L = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(L) < 1e-9) continue; const w1 = ((x.p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (x.p[1] - a[1])) / L, w2 = ((b[0] - a[0]) * (x.p[1] - a[1]) - (x.p[0] - a[0]) * (b[1] - a[1])) / L; if (w1 >= -0.01 && w2 >= -0.01 && w1 + w2 <= 1.01) z = Math.max(z, a[2] + (b[2] - a[2]) * w1 + (c[2] - a[2]) * w2); } if (z > 0) x.p[2] = z + 0.006; }
    utuh(m, 1.45);
    // --- topi koki: gelang mengikuti lingkar kepala, atasnya menggembung berlipit
    const h = B.bindP[J.head], tk = (y) => y - buildRigLama[J.head][1] + h[1], y0 = tk(1.645), N = 48, kpl = [...new Set([...m.bagian[0], ...m.bagian[4]])].map((i) => m.v[i]).filter((v) => berat(v, KEPALA) > 0.9 && v.p[1] > y0 - 0.012), zc = -0.006, miring = (z) => (z - 0.02) * 0.16, rk = lingkar(kpl, zc);
    const TB = 0.062, titik = (u, r, y) => { const a = u * 2 * Math.PI, x = Math.sin(a) * r, z = Math.cos(a) * r + zc; return [x, y + miring(z), z]; };
    permukaan(m, 1, N, 3, (u, v) => titik(u, rk(u) + 0.002 * Math.sin(v * Math.PI), y0 + TB * v), [744, 994, 268, 28], satu('head'), (u, v) => 235 + 20 * v);
    permukaan(m, 1, 72, 14, (u, v) => { const L = 1 - v, a = v < 0.5 ? smooth(v / 0.5) : 1, q = v < 0.5 ? 0 : (v - 0.5) / 0.5, rd = v < 0.5 ? lerp(rk(u) - 0.004, 0.128, a) : 0.128 * Math.cos((q * Math.PI) / 2) ** 0.8, lp = 1 + 0.045 * Math.cos(u * 2 * Math.PI * 18) * Math.min(1, v * 6) * Math.min(1, L * 4), yy = y0 + TB - 0.004 + (v < 0.5 ? 0.085 * (v / 0.5) : 0.085 + 0.045 * Math.sin((q * Math.PI) / 2)) + 0.006 * Math.sin(u * 2 * Math.PI * 3 + 1) * v; return titik(u, Math.max(0.0005, rd * lp), yy); }, [744, 906, 268, 84], satu('head'), (u, v) => 255 - 75 * (0.5 - 0.5 * Math.cos(u * 2 * Math.PI * 18)) * Math.min(1, (1 - v) * 3) - 40 * bump(v, 0, 0.12));
    m.bagian[4] = m.bagian[4].filter((_, i, L) => { const q = i - (i % 3); return [0, 1, 2].some((k) => m.v[L[q + k]].p[1] < y0 + 0.02 + miring(m.v[L[q + k]].p[2])); }); // rambut di dalam topi tidak digambar
    kotak(d, [740, 902, 276, 92], (u, v) => kali([250, 250, 247], 1 - 0.05 * (0.5 + 0.5 * Math.cos(u * 2 * Math.PI * 18)))); kotak(d, [740, 994, 276, 30], (u, v) => (v > 0.78 ? HIJAU : [250, 250, 247]));
    // --- syal leher jingga dengan simpul
    const l = B.bindP[J.neck], y1 = l[1] - 0.012, KN = [862, 480, 140, 60], leher = (p) => { const t = clamp((p[1] - (l[1] - 0.05)) / 0.06, 0, 1), a = Math.round(255 * t * 0.6); return [[J.chest, 255 - a], [J.neck, a], [0, 0], [0, 0]]; };
    permukaan(m, 1, 40, 10, (u, v) => { const a = u * 2 * Math.PI, b = v * 2 * Math.PI, rx = 0.068, rz = 0.071, t = 0.0175 * (1 + 0.12 * Math.sin(a * 9 + b)), dx = Math.sin(a), dz = Math.cos(a), k = Math.cos(b) * t, q = -Math.sin(b) * t * 1.15; return [dx * (rx + k), y1 + q - 0.03 * Math.max(0, dz) + 0.012 * Math.max(0, -dz), -0.004 + dz * (rz + k)]; }, KN, leher, (u, v) => 225 + 30 * Math.cos(v * 2 * Math.PI));
    const ks = [0, y1 - 0.034, 0.083]; permukaan(m, 1, 12, 8, (u, v) => { const a = u * 2 * Math.PI, b = (v - 0.5) * Math.PI; return [ks[0] + 0.017 * Math.sin(a) * Math.cos(b), ks[1] + 0.015 * Math.sin(b), ks[2] + 0.013 * Math.cos(a) * Math.cos(b)]; }, KN, leher);
    for (const s of [1, -1]) permukaan(m, 1, 8, 6, (u, v) => { const a = u * 2 * Math.PI, w = 1 - v, L = 0.075 * w, lb = 0.006 + 0.016 * w; return [ks[0] + s * (0.006 + L * 0.5) + Math.sin(a) * lb, ks[1] - L * 0.85, ks[2] + 0.004 + 0.016 * w + Math.cos(a) * 0.004]; }, KN, leher);
    kotak(d, [KN[0] - 4, KN[1] - 4, KN[2] + 8, KN[3] + 8], (u, v) => kali([240, 122, 28], 0.94 + 0.08 * Math.sin(u * 70 + v * 9)));
    m.lids = m.lids.slice(); m.mouth = m.mouth.slice(); return [m, d];
  },
};
const buildRigLama = buildRig(CHAR.nasgor.body).bindP;
const C = await chrome(); try { for (const id of process.argv.slice(2)) { const [m, d] = await PEMBUAT[id](C); tulis(id, m); if (d) await C.simpan(id, d); } } finally { C.tutup(); }
