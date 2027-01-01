// Genggaman: jari (tiga ruas) dan jempol (dua ruas) melingkar mengikuti tebal barang, dan barang duduk di antara telapak dan jari.
// Semua ukuran dalam meter untuk badan setinggi 1,75 m, pada ruang sendi tangan: -y ke ujung jari, +z ke jempol, telapak menghadap -x (tangan kanan).
import { J } from '../shared/rig.js';
import { D2R, clamp, smooth, qinv, qrot, sub } from '../shared/m3.js';

const TELAPAK = 0.02, TEBAL = 0.0085, PANGKAL = [-0.003, -0.085], RUAS = [0.04, 0.022, 0.018], JEMPOL = [-0.03, -0.025], SUDUT = 58 * D2R, RUASJ = [0.0405, 0.03];
const MAKS = [1.5, 1.75, 1.3];

// titik tengah gagang berjari-jari r di dalam kepalan
export const titik = (r, s = 1) => [-(TELAPAK * s + r), -0.072 * s, 0];
// garis singgung berantai: tiap ruas ditekuk sampai menyentuh permukaan gagang. arah 1 = jari, -1 = jempol (datang dari sisi lawannya)
function lilit(P, a, C, R, L, arah, lo, hi) {
  const out = []; let [x, y] = P;
  L.forEach((l, i) => {
    const dx = C[0] - x, dy = C[1] - y, d = Math.hypot(dx, dy), t = Math.atan2(-dx, -dy) - arah * Math.asin(Math.min(1, R / d)); let k = t - a; if (k < -Math.PI) k += 2 * Math.PI; else if (k > Math.PI) k -= 2 * Math.PI; k = clamp(k, lo[i], hi[i]); a += k; out.push(k); x -= Math.sin(a) * l; y -= Math.cos(a) * l;
  }); return out;
}
const ingat = new Map();
// sudut [jari1, jari2, jari3, jempol1, jempol2] untuk gagang berjari-jari r
export function lengkung(r, s = 1) {
  const q = Math.max(0.009, r / s), key = Math.round(q * 2000); if (ingat.has(key)) return ingat.get(key);
  const C = titik(q), o = [...lilit(PANGKAL, 0, C, q + TEBAL, RUAS, 1, [0, 0, 0], MAKS), ...lilit(JEMPOL, SUDUT, C, q + TEBAL, RUASJ, -1, [-0.9, -0.9], [0.6, 0.1])]; ingat.set(key, o); return o;
}
// barang pipih di telapak: jari menyangga dari belakang, ujungnya mengait tepi jauh, jempol menahan dari depan
export const PIPIH = [5, 78, 42, -18, -24].map((v) => v * D2R);
// lembaran atau map dijepit: jari lurus di belakang, jempol di depan
export const JEPIT = [10, 8, 6, -24, -20].map((v) => v * D2R);
// tangan kosong: g 0 = terbuka, 1 = mengepal
export const kosong = (g, out) => { const k = Math.max(0, g), j = clamp((g - 0.3) / 0.7, 0, 1); out[0] = g * 1.4; out[1] = k * 1.62; out[2] = k * 0.95; out[3] = -0.55 * j; out[4] = -0.6 * j; return out; };

// Model aslinya hanya punya satu ruas jari dan jempol kaku; bobot tulangnya dibagi ulang ke ruas-ruas baru saat model dimuat.
export function bagiJari(g, R) {
  const s = R.s, { mi, mw, positions: P } = g;
  const pindah = (k, dari, ke, f) => { // pindahkan bagian f dari bobot tulang `dari` ke `ke`
    if (f <= 0.002) return; let a = -1, b = -1; for (let q = 0; q < 4; q++) { const i = k * 4 + q; if (mw[i] > 0 && mi[i] === dari) a = i; else if (b < 0 || mw[i] < mw[b]) b = i; } if (a < 0) return;
    if (f > 0.998) { mi[a] = ke; return; } const w = mw[a] * f, sisa = mw[b]; mw[a] -= w; mi[b] = ke; mw[b] = w; if (sisa > 0) mw[a] += sisa;
  };
  // kulit tangan (atau sarung tangannya) = bagian model yang memuat jari; lengan baju tidak ikut
  const jumlah = g.ranges.map(([, , v0, vc]) => { let n = 0; for (let k = v0; k < v0 + vc; k++) for (let q = 0; q < 4; q++) if ((mi[k * 4 + q] === J.fingR || mi[k * 4 + q] === J.fingL) && mw[k * 4 + q] > 0.5) n++; return n; });
  const [, , v0, vc] = g.ranges[jumlah.indexOf(Math.max(...jumlah))];
  for (const S of ['R', 'L']) {
    const x = S === 'R' ? 1 : -1, H = J['hand' + S], F = J['fing' + S], qi = qinv(R.bindW[H]), o = R.bindP[H];
    for (let k = v0; k < v0 + vc; k++) {
      let wh = 0, wf = 0; for (let q = 0; q < 4; q++) { if (mi[k * 4 + q] === H) wh += mw[k * 4 + q]; if (mi[k * 4 + q] === F) wf += mw[k * 4 + q]; } if (wh + wf < 0.02) continue;
      const l = qrot(qi, sub([P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], o)), px = (l[0] * x) / s, py = l[1] / s, pz = l[2] / s;
      if (wf > 0) { const a = smooth((-0.12 - py) / 0.01), b = smooth((-0.142 - py) / 0.01); if (b > 0) { pindah(k, F, J['ruas' + S], 1); pindah(k, J['ruas' + S], J['ujung' + S], b); } else pindah(k, F, J['ruas' + S], a); }
      if (wh > 0) { const dx = px - JEMPOL[0], dy = py - JEMPOL[1], u = -0.848 * dx - 0.53 * dy, t = Math.abs(-0.53 * dx + 0.848 * dy), m = smooth((pz - 0.024) / 0.012) * smooth((0.026 - t) / 0.008), a = smooth((u - 0.002) / 0.014) * m, b = smooth((u - 0.035) / 0.011) * m; if (b > 0) { pindah(k, H, J['jemp' + S], a); pindah(k, J['jemp' + S], J['kuku' + S], b); } else pindah(k, H, J['jemp' + S], a); }
    }
  }
}
