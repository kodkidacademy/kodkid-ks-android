// Definisi kerangka. Pose nol: lengan & kaki lurus ke bawah, wajah ke +Z, kanan karakter = +X.
import { D2R, add, qmul, qrot, qz } from './m3.js';

// Saklar desain karakter: false = kepala melayang tanpa leher (model chars-t, dibuat tools/leher.js), true = desain lama dengan leher.
// Desain lama tersimpan utuh di public/assets/chars-r; setelah mengubah saklar, jalankan npm run build.
export const LEHER = false;

export const J = {};
const ORDER = [
  ['hips', null], ['spine', 'hips'], ['chest', 'spine'], ['neck', 'chest'], ['head', 'neck'],
  ['clavR', 'chest'], ['armR', 'clavR'], ['foreR', 'armR'], ['handR', 'foreR'], ['fingR', 'handR'],
  ['clavL', 'chest'], ['armL', 'clavL'], ['foreL', 'armL'], ['handL', 'foreL'], ['fingL', 'handL'],
  ['thighR', 'hips'], ['shinR', 'thighR'], ['footR', 'shinR'],
  ['thighL', 'hips'], ['shinL', 'thighL'], ['footL', 'shinL'],
  ['belly', 'spine'], ['mouth', 'head'], ['lids', 'head'], ['hair', 'head'], ['cloth', 'hips'],
  // ruas jari dan jempol tambahan; harus tetap di akhir karena berkas model menyimpan nomor tulang di atas (lihat client/genggam.js)
  ['ruasR', 'fingR'], ['ujungR', 'ruasR'], ['jempR', 'handR'], ['kukuR', 'jempR'], ['ruasL', 'fingL'], ['ujungL', 'ruasL'], ['jempL', 'handL'], ['kukuL', 'jempL'],
  ['kainR', 'hips'], ['kainL', 'hips'], // kain panjang (jas dr. Edan): mengikuti ayunan paha tanpa puntirannya
];
export const JOINTS = ORDER.map(([name]) => name);
ORDER.forEach(([n], i) => { J[n] = i; });
export const PARENT = ORDER.map(([, p]) => (p === null ? -1 : J[p]));
export const ARM_BIND = 52 * D2R;

export function buildRig(b) {
  const s = b.h / 1.75, w = b.shoulder ?? 1, leg = (b.leg ?? 1) * s;
  const D = {
    s, thigh: 0.43 * leg, shin: 0.41 * leg, ankle: 0.075 * s, hipDrop: 0.04 * s,
    arm: 0.285 * s * (b.arm ?? 1), fore: 0.255 * s * (b.arm ?? 1),
  };
  D.leg = D.thigh + D.shin; D.hip = D.leg + D.ankle + D.hipDrop; D.reach = D.arm + D.fore;
  const hw = 0.092 * s * (b.hipW ?? 1), sw = 0.155 * s * w;
  const off = {
    hips: [0, D.hip, 0], spine: [0, 0.1 * s, 0], chest: [0, 0.17 * s, -0.005], neck: [0, 0.245 * s, -0.012], head: [0, 0.095 * s, 0.016],
    clavR: [0.025, 0.168 * s, 0.0], armR: [sw, 0.005, -0.005], foreR: [0, -D.arm, 0], handR: [0, -D.fore, 0], fingR: [0, -0.085 * s, 0], ruasR: [-0.002 * s, -0.04 * s, 0], ujungR: [-0.002 * s, -0.022 * s, 0], jempR: [-0.03 * s, -0.025 * s, 0.045 * s], kukuR: [-0.0343 * s, -0.0215 * s, 0.002 * s],
    thighR: [hw, -D.hipDrop, 0], shinR: [0, -D.thigh, 0], footR: [0, -D.shin, 0], kainR: [hw, -D.hipDrop, 0],
    belly: [0, 0.03 * s, 0.06], mouth: [0, 0.018, 0.094], lids: [0, 0.073, 0.0765], hair: [0, 0.1, -0.06], cloth: [0, 0, 0],
  };
  for (const k of ['clav', 'arm', 'fore', 'hand', 'fing', 'ruas', 'ujung', 'jemp', 'kuku', 'kain', 'thigh', 'shin', 'foot']) { const o = off[k + 'R']; off[k + 'L'] = [-o[0], o[1], o[2]]; }
  D.off = JOINTS.map((n) => off[n]);
  // pose bind: lengan direntangkan supaya permukaan badan & lengan tidak menyatu saat modeling
  D.bindQ = JOINTS.map((n) => (n === 'armR' ? qz(ARM_BIND) : n === 'armL' ? qz(-ARM_BIND) : [0, 0, 0, 1]));
  D.bindP = []; D.bindW = [];
  JOINTS.forEach((_, i) => {
    const p = PARENT[i];
    if (p < 0) { D.bindP[i] = D.off[i]; D.bindW[i] = D.bindQ[i]; return; }
    D.bindP[i] = add(D.bindP[p], qrot(D.bindW[p], D.off[i])); D.bindW[i] = qmul(D.bindW[p], D.bindQ[i]);
  });
  return D;
}
