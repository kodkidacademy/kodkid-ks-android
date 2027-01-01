// Desain tanpa leher (kepala melayang). Modelnya dibuat tools/leher.js saat npm run build; di sini hanya letak sendi kepalanya.
// Mengembalikan desain lama: lihat saklar LEHER di shared/rig.js.
import { J } from '../shared/rig.js';

const KPL = [J.head, J.mouth, J.lids, J.hair];
// sendi kepala ikut naik bersama modelnya
export function naikkan(R, naik) { if (naik === undefined) return; R.angkat = R.off[J.head][1] + naik; R.off[J.head] = [R.off[J.head][0], R.off[J.head][1] + naik, R.off[J.head][2]]; for (const j of KPL) R.bindP[j] = [R.bindP[j][0], R.bindP[j][1] + naik, R.bindP[j][2]]; }

// kepala menunduk, mendongak, atau miring: dinaikkan sedikit supaya dagunya tidak masuk ke kerah
export const ruang = (p, r) => Math.sin(Math.min(1.2, Math.abs(p))) * (p > 0 ? 0.045 : 0.02) + Math.sin(Math.min(1.2, Math.abs(r))) * 0.02;
