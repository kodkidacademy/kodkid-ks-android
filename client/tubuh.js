// Penampang badan & kepala tiap karakter (diukur dari mesh-nya), dipakai solver supaya tangan tidak menembus badan.
import { J } from '../shared/rig.js';

const BADAN = new Set([J.hips, J.spine, J.chest, J.belly, J.clavR, J.clavL, J.neck]), KEPALA = new Set([J.head, J.mouth, J.lids, J.hair]), NB = 14;
// profil: untuk tiap irisan mendatar -> [setengah lebar, tonjolan depan, tonjolan belakang], relatif ke sendi acuan
function profil(g, R, set, akar, lo, hi) {
  const o = R.bindP[akar], P = g.positions, a = Array.from({ length: NB }, () => [[], [], []]);
  for (let k = 0; k < g.n; k++) {
    let w = 0; for (let q = 0; q < 4; q++) if (set.has(g.mi[k * 4 + q])) w += g.mw[k * 4 + q]; if (w < 0.75) continue;
    const y = P[k * 3 + 1] - o[1], i = Math.floor(((y - lo) / (hi - lo)) * NB); if (i < 0 || i >= NB) continue;
    const x = Math.abs(P[k * 3] - o[0]), z = P[k * 3 + 2] - o[2]; a[i][0].push(x); a[i][z > 0 ? 1 : 2].push(Math.abs(z));
  }
  const r = a.map((s) => s.map((v) => (v.length < 3 ? 0 : v.sort((p, q) => p - q)[Math.floor((v.length - 1) * 0.93)])));
  for (let c = 0; c < 3; c++) for (let i = 1; i < NB; i++) if (!r[i][c]) r[i][c] = r[i - 1][c] * 0.8;
  return { lo, hi, r };
}
export function ukur(g, R) {
  if (g.tubuh) return g.tubuh; const s = R.s, y = (j) => R.bindP[J[j]][1] - R.bindP[J.chest][1];
  let top = 0, bibir = 0.094; for (let k = 0; k < g.n; k++) { if (g.mi[k * 4] === J.head && g.mw[k * 4] > 0.6) top = Math.max(top, g.positions[k * 3 + 1] - R.bindP[J.head][1]); if (g.mi[k * 4] === J.mouth && g.mw[k * 4] > 0.6) bibir = Math.max(bibir, g.positions[k * 3 + 2] - R.bindP[J.head][2]); }
  return (g.tubuh = { badan: profil(g, R, BADAN, J.chest, y('hips') - 0.06 * s, y('neck') + 0.03 * s), kepala: profil(g, R, KEPALA, J.head, -0.07, top), bibir });
}
// dorongan [x, z] agar titik lokal p (jari-jari r) keluar dari profil; null bila tidak menembus
export function dorong(f, p, r) {
  const u = ((p[1] - f.lo) / (f.hi - f.lo)) * NB - 0.5; if (u < -1.2 || u > NB + 0.2) return null;
  const i = Math.max(0, Math.min(NB - 2, Math.floor(u))), t = Math.max(0, Math.min(1, u - i)), A = f.r[i], B = f.r[i + 1], tepi = u > NB - 1 ? 1 - (u - NB + 1) / 1.2 : u < 0 ? 1 + u / 1.2 : 1;
  const c = p[2] > 0 ? 1 : 2, rx = (A[0] + (B[0] - A[0]) * t) * tepi + r, rz = (A[c] + (B[c] - A[c]) * t) * tepi + r, e = Math.hypot(p[0] / rx, p[2] / rz); if (e >= 1) return null;
  let nx = p[0] / (rx * rx), nz = p[2] / (rz * rz); if (e < 0.05) { nx = 0; nz = 1; } const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
  const d = (1 - e) / Math.max(1e-4, Math.hypot(nx / rx, nz / rz)); return [nx * d, nz * d];
}
