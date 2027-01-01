// Pose = 59 kanal angka. Tangan & kaki diatur lewat posisi target (IK), bukan sudut sendi,
// supaya gerakan membentuk busur alami dan bisa dihaluskan dengan pegas.
import { J, JOINTS, PARENT } from '../shared/rig.js';
import { D2R, add, sub, mul, dot, cross, len, norm, clamp, qmul, qinv, qrot, qx, qy, qz, qypr, qaxis, qbasis, qnlerp, smooth, lerp } from '../shared/m3.js';
import { dorong } from './tubuh.js';
import { ruang } from './leher.js';
import { kosong } from './genggam.js';

export const N = 59;
export const CH = { HX: 0, HY: 1, HZ: 2, HP: 3, HW: 4, HR: 5, SP: 6, SY: 7, SR: 8, NP: 9, NY: 10, NR: 11, R: 12, L: 20, RF: 28, LF: 34, MO: 40, EY: 41, FF: 42 };

// Bentuk ringkas pose:
// hip [x, y(1=berdiri), z]  rot [pitch, yaw, roll]  sp/nk [pitch, yaw, roll]
// R/L tangan [keluar, atas, depan (1 = panjang lengan, relatif bahu), siku, pergelangan, puntir, genggam, angkat bahu]
// rf/lf kaki [keluar, atas, depan (meter, dari titik pijak), lutut, pitch, yaw]   mo mulut  ey mata  ff kaki lemas
// mR/mL tempelkan telapak ke kepala [keluar, atas, depan (meter dari sendi kepala), bobot 0-1]
// aR/aL arah jempol atau gagang barang [keluar, atas, depan (terhadap dada; panjang 0 = otomatis), tekuk telapak ke belakang °]
// Menulis R/L tanpa mR/aR berarti kembali ke otomatis.
const MAP = { hip: 0, rot: 3, sp: 6, nk: 9, R: 12, L: 20, rf: 28, lf: 34, mo: 40, ey: 41, ff: 42, mR: 43, aR: 47, mL: 51, aL: 55 };
export function pose(base, spec) {
  const p = base ? Float32Array.from(base) : new Float32Array(N);
  if (spec.R) { p[46] = 0; p.fill(0, 47, 51); } if (spec.L) { p[54] = 0; p.fill(0, 55, 59); }
  for (const k in spec) { const o = MAP[k], v = spec[k]; if (o === undefined) continue; if (typeof v === 'number') p[o] = v; else for (let i = 0; i < v.length; i++) if (v[i] != null) p[o + i] = v[i]; }
  return p;
}
// tangan yang akan ditempel ke muka langsung menuju titiknya, tidak lewat tengah kepala
export function rapi(k) { for (let i = k.length - 2; i >= 0; i--) for (const m of [43, 51]) { const p = k[i][1], n = k[i + 1][1]; if (!p[m + 3] && !p[m] && !p[m + 1] && !p[m + 2] && (n[m] || n[m + 1] || n[m + 2])) { const q = Float32Array.from(p); for (let c = 0; c < 3; c++) q[m + c] = n[m + c]; k[i][1] = q; } } return k; }
export function mirror(p) { // cermin kiri-kanan
  const q = Float32Array.from(p);
  for (let i = 0; i < 8; i++) { q[12 + i] = p[20 + i]; q[20 + i] = p[12 + i]; }
  for (let i = 0; i < 8; i++) { q[43 + i] = p[51 + i]; q[51 + i] = p[43 + i]; }
  for (let i = 0; i < 6; i++) { q[28 + i] = p[34 + i]; q[34 + i] = p[28 + i]; }
  for (const i of [0, 4, 5, 7, 8, 10, 11]) q[i] = -p[i];
  return q;
}

const perp = (v, d) => { const p = sub(v, mul(d, dot(v, d))), l = len(p); return l > 1e-4 ? mul(p, 1 / l) : null; };
const ikut = (a, b, v) => { const n = cross(a, b), l = len(n); return l < 1e-4 ? v : qrot(qaxis(mul(n, 1 / l), Math.atan2(l, dot(a, b))), v); }; // putar v seperti a menjadi b
const limb = (root, target, pole, a, b, dmin = 0.04) => { // IK dua tulang; pole = arah sendi tengah menonjol
  let v = sub(target, root), d = len(v); if (d < 1e-4) { v = [0, -1, 0]; d = 1e-4; }
  const dir = mul(v, 1 / d); d = clamp(d, Math.abs(a - b) + dmin, (a + b) * 0.9985);
  const pp = perp(pole, dir) || perp([0, 0, 1], dir) || [1, 0, 0], c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), s = Math.sqrt(1 - c * c);
  const u = add(mul(dir, c), mul(pp, s)), mid = add(root, mul(u, a)), end = add(root, mul(dir, d)), w = mul(sub(end, mid), 1 / b);
  return { u, w, mid, end, pp: perp(pp, u) || pp, flex: Math.acos(clamp(dot(u, w), -1, 1)) };
};

// batas pergelangan kaki terhadap betis (radian): puntir, jinjit, tekuk ke atas, miring. Mendekati batas geraknya melunak, tidak berhenti mendadak.
const PUNTIR = 0.7, JINJIT = 1.25, TEKUK = 0.7, MIRING = 0.45;
const lunak = (v, m) => { const a = Math.abs(v), k = m * 0.7; return a <= k ? v : Math.sign(v) * (k + (m - k) * Math.tanh((a - k) / (m - k))); };
const sendiKaki = (q) => { // [rotasi yang mungkin, kelebihan tekuk ke atas yang dibuang]
  if (q[3] < 0) q = q.map((v) => -v); const l = Math.hypot(q[1], q[3]) || 1, tw = 2 * Math.atan2(q[1] / l, q[3] / l), sw = qmul(q, qy(-tw)), n = Math.hypot(sw[0], sw[2]), a = 2 * Math.atan2(n, sw[3]), k = n > 1e-5 ? a / n : 2;
  const px = sw[0] * k, pz = sw[2] * k, x = px > 0 ? lunak(px, JINJIT) : lunak(px, TEKUK), z = lunak(pz, MIRING), m = Math.hypot(x, z);
  return [qmul(m > 1e-5 ? qaxis([x / m, 0, z / m], m) : [0, 0, 0, 1], qy(lunak(tw, PUNTIR))), Math.max(0, x - px)];
};

// hasil: lq (rotasi lokal), wp/wq (posisi & rotasi ruang root)
const TULJ = ['fing', 'ruas', 'ujung', 'jemp', 'kuku'], TITIK = [[0.4, 0.045], [0.75, 0.042], [1, 0.038]], PUTAR = [0, 0.2, 0.4, 0.6, 0.8, 1]; // [letak di lengan bawah, jari-jari]
export function makeSolver(rig, tubuh) {
  const lq = JOINTS.map(() => [0, 0, 0, 1]), wq = JOINTS.map(() => [0, 0, 0, 1]), wp = JOINTS.map(() => [0, 0, 0]), hip = [0, 0, 0], s = rig.s;
  const fk = (i) => { const p = PARENT[i]; wp[i] = add(wp[p], qrot(wq[p], rig.off[i])); wq[i] = qmul(wq[p], lq[i]); };
  const setW = (i, q) => { const p = PARENT[i]; wp[i] = add(wp[p], qrot(wq[p], rig.off[i])); wq[i] = q; lq[i] = qmul(qinv(wq[p]), q); };
  function solve(c, grab) {
    hip[0] = c[0] * s; hip[1] = c[1] * rig.hip; hip[2] = c[2] * s;
    wp[0] = hip; wq[0] = lq[0] = qypr(c[3] * D2R, c[4] * D2R, c[5] * D2R);
    lq[J.spine] = qypr(c[6] * D2R * 0.5, c[7] * D2R * 0.45, c[8] * D2R * 0.5); fk(J.spine);
    lq[J.chest] = qypr(c[6] * D2R * 0.5, c[7] * D2R * 0.55, c[8] * D2R * 0.5); fk(J.chest);
    lq[J.neck] = qypr(c[9] * D2R * 0.4, c[10] * D2R * 0.4, c[11] * D2R * 0.45); fk(J.neck);
    if (rig.angkat) rig.off[J.head][1] = rig.angkat + ruang(c[9] * D2R, c[11] * D2R);
    lq[J.head] = qypr(c[9] * D2R * 0.6, c[10] * D2R * 0.6, c[11] * D2R * 0.55); fk(J.head);
    for (let k = 0; k < 2; k++) {
      const x = k ? -1 : 1, o = k ? 20 : 12, S = k ? 'L' : 'R', cl = J['clav' + S], ar = J['arm' + S], fo = J['fore' + S], ha = J['hand' + S], fi = J['fing' + S];
      lq[cl] = qmul(qz(x * (c[o + 7] - 5) * D2R), qy(-x * clamp(c[o + 2], -0.4, 1) * 0.22)); fk(cl);
      const sh = add(wp[cl], qrot(wq[cl], rig.off[ar])), Q = wq[J.chest];
      let t = add(sh, qrot(Q, [c[o] * x * rig.reach, c[o + 1] * rig.reach, c[o + 2] * rig.reach]));
      const g = grab && grab[S], gw = g ? g.w : 0, m0 = o === 12 ? 43 : 51, a0 = m0 + 4, mw = clamp(c[m0 + 3], 0, 1), tel = 0.085 * s;
      let h = null; if (mw > 0) { h = add(wp[J.head], qrot(wq[J.head], [c[m0] * x, c[m0 + 1], c[m0 + 2]])); const e = norm(sub(h, add(sh, qrot(Q, [0.12 * x * s, -0.3 * s, 0.05])))); t = add(mul(t, 1 - mw), mul(sub(h, mul(e, tel)), mw)); }
      if (gw > 0) t = add(mul(t, 1 - gw), mul(g.p, gw));
      // arah jari: ikut lengan bawah, dibelokkan bila pergelangan ditekuk (kanal ke-4 aR/aL)
      const tk = c[a0 + 3] * D2R, jempol = qrot(Q, [c[a0] * x, c[a0 + 1], c[a0 + 2]]), jari = (w) => { const n = tk && perp(jempol, w); return n ? sub(mul(w, Math.cos(tk)), mul(cross(w, n), x * Math.sin(tk))) : w; };
      const luar = qrot(Q, [x, -0.35, 0]), bebas = !tubuh || (gw > 0.3 && g.lawan), siku = qrot(Q, [0.518 * x, -0.466, -0.746]);
      // acuan siku: ke bawah-belakang; bila hampir sejajar dengan lengan (tangan di depan mulut) arahnya tak menentu, jadi beralih ke samping luar
      const acuan = (ax) => { const p = sub(siku, mul(ax, dot(siku, ax))), w = smooth((len(p) - 0.3) / 0.4), l = perp(luar, ax); return w >= 1 || !l ? p : add(mul(norm(p), w), mul(l, 1 - w)); };
      const tekuk = (a) => { const ax = norm(sub(t, sh)); return limb(sh, t, qrot(qaxis(ax, x * (c[o + 3] + a) * D2R), acuan(ax)), rig.arm, rig.fore); };
      const kena = (p, r) => { // dorongan (ruang chest/kepala) untuk satu titik lengan
        const o = []; for (const [a, f] of [[J.head, tubuh.kepala], [J.chest, tubuh.badan]]) {
          let j = a, l = qrot(qinv(wq[j]), sub(p, wp[j])); if (j === J.chest && l[1] < -0.04) { j = J.spine; l = qrot(qinv(wq[j]), sub(p, wp[j])); l[1] -= rig.off[J.chest][1]; }
          const d = dorong(f, l, r); if (d) o.push([Math.hypot(d[0], d[1]), qrot(wq[j], [d[0], 0, d[1]])]); } return o; };
      const beban = (m) => { let n = 0; for (const [A, B, k, r] of [[sh, m.mid, 0.6, 0.03], [sh, m.mid, 0.82, 0.04], [m.mid, m.end, 0, 0.045], [m.mid, m.end, 0.3, 0.045], [m.mid, m.end, 0.65, 0.04]]) for (const [d] of kena(add(A, mul(sub(B, A), k)), r * s)) n += d; return n; };
      // Bila lengan menembus badan, siku diputar ke satu arah saja: ke samping luar, secukupnya. Arah tunggal + pendekatan
      // bertahap dari frame sebelumnya membuat hasilnya stabil (tidak bolak-balik seperti orang menggigil).
      let tuju = 0; if (!bebas) { const m0 = tekuk(0), b0 = beban(m0); if (b0 > 0) {
        const ax = norm(sub(t, sh)), p0 = perp(sub(m0.mid, sh), ax), p1 = perp(luar, ax), penuh = p0 && p1 ? (Math.atan2(dot(cross(p0, p1), ax), dot(p0, p1)) / D2R) * x : 0; let jw = 0, ja = 0;
        for (const f of PUTAR) { const k = Math.exp(-((f ? beban(tekuk(penuh * f)) : b0) + 0.01 * f) / 0.006); jw += k; ja += k * f; } tuju = (ja / jw) * penuh * smooth(b0 / 0.02); } }
      putar[S] = putar[S] === null ? tuju : putar[S] + clamp((tuju - putar[S]) * 0.25, -14, 14);
      let m, pra = null;
      for (let it = 0; ; it++) { // geser tangan sampai lengan tidak menembus badan atau kepala
        m = tekuk(putar[S]);
        if (h && gw < 0.3 && it < 2) { t = add(t, mul(sub(h, add(m.end, mul(jari(m.w), tel))), mw * 0.9)); continue; } // telapak (bukan pergelangan) yang harus tiba di titik muka
        pra ??= t; if (bebas || it === (h ? 6 : 4)) break; let geser = [0, 0, 0], maks = 0; const jr = jari(m.w);
        const cek = (p, r) => { for (const [n, v] of kena(p, r)) if (n > maks) { maks = n; geser = v; } };
        for (const [k, r] of TITIK) cek(add(m.mid, mul(sub(m.end, m.mid), k)), r * s);
        cek(add(m.end, mul(jr, tel)), 0.036 * s); if (c[o + 6] < 0.5) cek(add(m.end, mul(jr, tel * 1.9)), 0.02 * s);
        if (maks < 0.002) break; t = add(m.end, mul(geser, 1.05));
      }
      const dg = qrot(qinv(Q), sub(t, pra)), d0 = geserLalu[S]; geserLalu[S] = d0 ? add(d0, mul(sub(dg, d0), 0.35)) : dg; // dorongan dihaluskan antar-frame
      if (!bebas) { t = add(pra, qrot(Q, geserLalu[S])); m = tekuk(putar[S]); }
      // siku tidak boleh berputar mendadak dalam satu frame: paling banyak 16° sekali langkah
      const ax = norm(sub(t, sh)), baru = perp(sub(m.mid, sh), ax), dulu = lalu[S] && perp(ikut(qrot(Q, lalu[S][0]), ax, qrot(Q, lalu[S][1])), ax);
      if (baru && dulu && !bebas) { const a = Math.atan2(dot(cross(dulu, baru), ax), dot(dulu, baru)); if (Math.abs(a) > 0.28) m = limb(sh, t, qrot(qaxis(ax, Math.sign(a) * 0.28), dulu), rig.arm, rig.fore); }
      const kini = perp(sub(m.mid, sh), ax); lalu[S] = kini && [qrot(qinv(Q), ax), qrot(qinv(Q), kini)];
      const y = mul(m.u, -1), z = mul(m.pp, -1);
      setW(ar, qbasis(cross(y, z), y, z));
      // putaran telapak: ikut lengan, kecuali arah jempol ditentukan; lengan terangkat = telapak menghadap depan
      lq[fo] = qx(-m.flex); fk(fo);
      const w = m.w, T0 = qrot(wq[fo], qrot(qy(x * c[o + 5] * D2R), [0, 0, 1])), au = auto[S], ca = [c[a0] * x, c[a0 + 1], c[a0 + 2]], cw = clamp(len(ca), 0, 1), naik = smooth((dot(w, qrot(Q, [0, 1, 0])) - 0.3) / 0.45) * (1 - clamp(Math.abs(c[o + 5]) / 40, 0, 1));
      let des = [-x, 0.1, -0.05], dw = naik; if (au) { des = [au[0] * x, au[1], au[2]]; dw = 1; } if (cw > 0) { const n = norm(ca); des = norm(add(mul(norm(des), (1 - cw) * dw), mul(n, cw))); dw = Math.max(dw, cw); } dw *= 1 - gw;
      let D = norm(qrot(Q, des)); const ikat = gw > 0.02 && g.sumbu && !g.lawan; if (ikat) { D = norm(add(mul(D, 1 - gw), mul(g.sumbu, gw))); dw = Math.max(dw, gw); } const al = dot(D, w), pr = sub(D, mul(w, al)), pl = len(pr); let rol = 0;
      if (dw > 0 && pl > 1e-3) { const n = mul(pr, 1 / pl); rol = clamp(Math.atan2(-dot(cross(T0, n), w), dot(T0, n)), -2.4, 2.4) * dw * smooth(pl / 0.3); }
      const tw = (x * c[o + 5] * D2R + rol) * 0.5, eksplisit = au ? 1 : Math.max(cw, ikat ? gw : 0), miring = lerp(c[o + 4] * D2R, clamp(Math.atan2(al, pl), -0.6, 0.75), eksplisit);
      api.arah[S] = D; api.jelas[S] = eksplisit;
      lq[fo] = qmul(qx(-m.flex), qy(tw)); fk(fo);
      lq[ha] = qmul(qmul(qy(tw), qx(miring)), qz(x * c[a0 + 3] * D2R)); fk(ha);
      const jt = jari5[S] || kosong(clamp(c[o + 6], -0.1, 1.1), tmpJ), jk = jkini[S], lj = jk ? 0.35 : 1, jr = jk || (jkini[S] = [0, 0, 0, 0, 0]); for (let i = 0; i < 5; i++) { jr[i] += (jt[i] - jr[i]) * lj; lq[i ? J[TULJ[i] + S] : fi] = qz(-x * jr[i]); } fk(fi); // jari melingkari barang, atau mengepal sesuai kanal genggam
    }
    for (let k = 0; k < 2; k++) {
      const x = k ? -1 : 1, o = k ? 34 : 28, S = k ? 'L' : 'R', th = J['thigh' + S], sh = J['shin' + S], fo = J['foot' + S];
      const r = add(wp[0], qrot(wq[0], rig.off[th])), t = [c[o] * x * s, c[o + 1] * s + rig.ankle, c[o + 2] * s], K = c[o + 3] * D2R, ff = clamp(c[42], 0, 1), turun = qrot(wq[0], [0, -1, 0]);
      const injak = qmul(qy(c[o + 5] * x * D2R), qx(c[o + 4] * D2R)), hadap = qrot(qinv(wq[0]), qrot(injak, [0, 0, 1])), dt = Math.hypot(hadap[0], hadap[2]);
      // lutut menghadap depan panggul, ikut berbelok sebagian ke arah telapak, dan berputar bersama paha (jadi tidak terbalik saat kaki diangkat tinggi)
      const belok = lunak((Math.atan2(hadap[0], hadap[2]) - K * x) * smooth((hadap[2] / (dt || 1) + 1) / 0.6) * smooth(dt / 0.6) * 0.5, 0.6) * (1 - ff), Z = K * x + belok, pole = qrot(wq[0], [Math.sin(Z), 0, Math.cos(Z)]);
      let kaki = null;
      for (let it = 0; it < 2; it++) {
        const m = limb(r, t, ikut(turun, norm(sub(t, r)), pole), rig.thigh, rig.shin, 0.22 * s), y = mul(m.u, -1);
        setW(th, qbasis(cross(y, m.pp), y, m.pp)); { const d = qrot(qinv(wq[0]), m.u), n = Math.hypot(d[1], d[2]), zk = n > 0.1 ? [0, d[2] / n, -d[1] / n] : [0, 0, 1], yk = mul(d, -1), A = qbasis(norm(cross(yk, zk)), yk, norm(cross(cross(yk, zk), yk))), w = 1 - d[1], l = Math.hypot(d[2], w, d[0]), B = l > 0.05 ? [-d[2] / l, 0, d[0] / l, w / l] : [1, 0, 0, 0], k = smooth((Math.abs(d[0]) - 0.3) / 0.35); lq[J['kain' + S]] = k ? qnlerp(A, B, k) : A; } // kain selalu menghadap depan-atas, tidak ikut berpuntir; paha yang terbuka ke samping memakai ayunan terpendek
        lq[sh] = qx(m.flex); fk(sh);
        kaki = sendiKaki(qmul(qinv(wq[sh]), injak)); if (it || ff > 0.5 || kaki[1] < 0.02 || c[o + 1] > 0.05) break;
        t[1] += 0.13 * s * Math.sin(Math.min(1.2, kaki[1])); // jongkok dalam: tumit terangkat, ujung kaki tetap di lantai
      }
      const planted = kaki[0];
      if (ff <= 0) lq[fo] = planted; else { const f = qx(0.5), d = f[0] * planted[0] + f[3] * planted[3] < 0 ? -1 : 1, q = planted.map((v, i) => v * d * (1 - ff) + f[i] * ff), l = Math.hypot(...q) || 1; lq[fo] = q.map((v) => v / l); }
      fk(fo);
    }
    lq[J.lids] = qx(clamp(c[41], -0.2, 1) * 1.0);
    return api;
  }
  const lalu = { R: null, L: null }, putar = { R: null, L: null }, geserLalu = { R: null, L: null }, auto = { R: null, L: null }, jari5 = { R: null, L: null }, jkini = { R: null, L: null }, tmpJ = [0, 0, 0, 0, 0], api = { lq, wp, wq, hip, solve, auto, jari: jari5, arah: { R: [0, 0, 1], L: [0, 0, 1] }, jelas: { R: 0, L: 0 } };
  return api;
}
