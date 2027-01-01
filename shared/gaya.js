// Gaya freestyle: 6 gaya standar (semua karakter) + 1 gaya spesial per karakter. Lintasan bola dihitung dengan fungsi yang sama
// di server dan client, jadi bola selalu menempel pas dengan gerakan kaki.
import { BR } from './moves.js';
import { clamp, lerp, smooth } from './m3.js';

const PI = Math.PI, bump = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin(((u - a) / (b - a)) * PI)), seg = (u, a, b) => smooth((u - a) / (b - a));

// dur = lama, win = [mulai, selesai] saat bisa mengecoh, v = laju maju, gain = isi Bar Gaya, lari = kaki ikut berlari
export const TRIK = {
  gunting: { name: 'Gunting Ganda', dur: 0.8, win: [0.1, 0.6], v: 2.6, gain: 14 },
  putar: { name: 'Putar Marseille', dur: 0.85, win: [0.08, 0.7], v: 2.4, gain: 17 },
  elastis: { name: 'Elastis', dur: 0.6, win: [0.12, 0.46], v: 3.0, gain: 15 },
  kolong: { name: 'Kolong Jembatan', dur: 0.75, win: [0.08, 0.5], v: 4.4, gain: 22, lari: 1 },
  pelangi: { name: 'Pelangi', dur: 1.0, win: [0.2, 0.85], v: 4.0, gain: 20, lari: 1 },
  timang: { name: 'Timang Keliling Dunia', dur: 1.8, win: [0.9, 1.35], v: 0, gain: 16 },
};

// Gaya spesial. at = saat efek mengenai lawan, r = jangkauan, eff = reaksi lawan, v = [[mulai, selesai, laju]], prop = alat peraga
// eff: beku | bingung | suap | banting | licin | mundur | palak | kenyang | hadang | rapat | minggir. sup = lama waktu tembakan super (bawaannya 6 detik)
export const SPESIAL = {
  polisi: { name: 'Tilang Bola', desc: 'Bola dipantulkan di perut, peluit berbunyi, lawan mematung kena tilang.', dur: 2.0, at: 0.75, r: 4.2, eff: 'beku', v: [[1.0, 1.9, 3.8]], prop: { R: 'peluit' } },
  tentara: { name: 'Komando Kinclong', desc: 'Bola menempel di kepala botak sambil maju jalan menabrak lawan.', dur: 2.0, at: 0.55, until: 1.85, r: 1.3, eff: 'banting', v: [[0.5, 1.85, 4.6]], lari: [0.5, 1.85] },
  dokter: { name: 'Operasi Bola', desc: 'Bola disuntik lalu berputar gila. Lawan pusing dan arahnya terbalik.', dur: 1.9, at: 0.7, r: 3.4, eff: 'bingung', v: [[0.9, 1.8, 3.6]], prop: { R: 'suntik' } },
  koruptor: { name: 'Uang Damai', desc: 'Sebar amplop: lawan sibuk memungut, bola lewat begitu saja.', dur: 1.9, at: 0.6, r: 4.0, eff: 'suap', v: [[0.9, 1.8, 3.6]], prop: { R: 'uang' } },
  bakso: { name: 'Bola Beranak', desc: 'Bola tampak jadi tiga. Lawan bingung mengejar yang mana.', dur: 1.8, at: 0.55, r: 3.6, eff: 'bingung', v: [[0.5, 1.7, 3.4]], kembar: 1 },
  nasgor: { name: 'Osengan Api', desc: 'Bola ditumis di wajan sampai menyala, lawan terpental kepanasan.', dur: 2.0, at: 1.15, r: 2.6, eff: 'banting', v: [[1.25, 1.9, 3.6]], prop: { R: 'wajanrata' }, api: 1 },
  ketoprak: { name: 'Ulekan Gasing', desc: 'Bola diulek sampai jadi gasing, tanah bergetar, lawan jatuh.', dur: 1.8, at: 0.62, r: 2.8, eff: 'banting', v: [[1.0, 1.7, 3.8]], prop: { R: 'ulekan' }, gempa: 1 },
  gorengan: { name: 'Seluncur Minyak', desc: 'Berseluncur di atas minyak jelantah. Lawan di jalurnya terpeleset.', dur: 1.8, at: 0.4, until: 1.6, r: 1.6, eff: 'licin', v: [[0.35, 1.6, 5.4]] },
  gojek: { name: 'Antar Kilat', desc: 'Bola diantar naik motor. Lawan yang menghalangi terpental.', dur: 2.1, at: 0.4, until: 1.8, r: 1.35, eff: 'banting', v: [[0.4, 1.8, 6.4]], prop: { root: 'motor' }, kendaraan: 1 },
  pegawai: { name: 'Kejar Absen', desc: 'Lari zig-zag secepat kilat karena telat masuk kantor.', dur: 1.8, at: 0.3, until: 1.5, r: 1.5, eff: 'bingung', v: [[0.25, 1.55, 6.2]], lari: [0.25, 1.6], zig: 1 },
  preman: { name: 'Palak Bola', desc: 'Digertak: lawan angkat tangan dan Bar Gaya-nya dirampas.', dur: 1.8, at: 0.6, r: 3.6, eff: 'palak', v: [[0.95, 1.7, 3.6]] },
  parkir: { name: 'Terus... Terus...', desc: 'Peluit parkir: lawan berjalan mundur sampai menabrak pagar.', dur: 2.0, at: 0.6, r: 5.0, eff: 'mundur', v: [[0.9, 1.9, 3.8]], prop: { R: 'peluit' } },
  kost: { name: 'Cucian Terbang', desc: 'Bola hilang di balik cucian seminggu. Baunya bikin lawan pusing.', dur: 1.8, at: 0.5, r: 3.4, eff: 'bingung', v: [[0.7, 1.7, 3.8]], sembunyi: [0.5, 1.15] },
  petani: { name: 'Bajak Sawah', desc: 'Cangkul menghantam tanah, bola meloncat di atas gelombang lumpur.', dur: 2.0, at: 0.85, until: 1.6, r: 1.7, eff: 'banting', v: [[1.0, 1.85, 4.8]], prop: { R: 'cangkul' }, gempa: 1 },
  sultan: { name: 'Mobil Papa', desc: 'Bola ditaruh di kap mobil sport, lalu ngebut lewat tengah.', dur: 2.1, at: 0.4, until: 1.8, r: 1.6, eff: 'banting', v: [[0.4, 1.8, 7.0]], prop: { root: 'mobil' }, kendaraan: 1 },
  koki: { name: 'Ompreng Terbang', desc: 'Ompreng penuh lauk melayang ke lawan. Mereka makan sampai kenyang, lalu larinya jadi lambat.', dur: 1.9, at: 0.6, r: 4.4, eff: 'kenyang', v: [[0.95, 1.8, 3.8]], prop: { L: 'ompreng' } },
  lori: { name: 'Lori Ngebut', desc: 'Bola didorong bumper lori yang ngebut. Lawan yang menghalangi terpental.', dur: 2.1, at: 0.4, until: 1.8, r: 1.65, eff: 'banting', v: [[0.4, 1.8, 6.7]], prop: { root: 'truk' }, kendaraan: 1 },
  menteri: { name: 'Rapat Dadakan', desc: 'Panggilan rapat lewat pengeras suara. Lawan di sekitarnya langsung duduk dan sibuk mencatat.', dur: 2.0, at: 0.75, r: 4.6, eff: 'rapat', v: [[1.0, 1.9, 4.2]], prop: { R: 'megafon', L: 'map' } },
  presiden: { name: 'Karpet Merah', desc: 'Karpet merah tergelar ke arah gawang. Ia melesat di atasnya, lawan yang menghalangi terpental ke pinggir. Kakinya menyala 8 detik, lebih lama dari yang lain.', dur: 2.1, at: 0.45, until: 1.75, r: 0.8, eff: 'minggir', v: [[0.55, 1.8, 6.6]], karpet: 1, sup: 8 },
  kades: { name: 'Gotong Royong', desc: 'Kentongan dipukul, warga berdatangan. Tiap lawan dihadang dua warga yang membawa bambu.', dur: 2.0, at: 0.75, r: 5.5, eff: 'hadang', v: [[1.0, 1.9, 4.0]], prop: { L: 'kentongan', R: 'pentungan' } },
};

export const speedAt = (v, t) => { for (const [a, b, s] of v) if (t >= a && t < b) return s * Math.min(1, (t - a) / 0.12 + 0.2, (b - t) / 0.12 + 0.2); return 0; };

// Posisi bola relatif badan: [kanan, atas, depan] meter. h = tinggi badan, sd = sisi (+1 kanan / -1 kiri)
const D = 0.46;
const JALUR = {
  gunting: () => [0, BR, D + 0.04],
  putar: (u) => { const a = 2 * PI * seg(u, 0.05, 0.95); return [Math.sin(a) * 0.36, BR, 0.12 + Math.cos(a) * (D - 0.12)]; },
  elastis: (u, t, h, sd) => [(u < 0.42 ? 0.42 * seg(u, 0.05, 0.42) : lerp(0.42, -0.34, seg(u, 0.42, 0.68)) * (1 - seg(u, 0.8, 1))) * sd, BR, D],
  kolong: (u) => [0, BR, D + 1.35 * bump(u, 0.12, 1)],
  pelangi: (u, t, h) => { if (u < 0.22) { const k = seg(u, 0, 0.22); return [0.05, BR + 0.35 * k * k, lerp(D, -0.34, k)]; } const k = (u - 0.22) / 0.78; return [0.03, lerp(BR + 0.35, BR, k) + 4 * (h + 0.35) * k * (1 - k), -0.34 + (D + 0.34 + 0.35 * Math.sin(k * PI)) * k]; },
  timang: (u, t) => { const b = t < 0.15 ? 0 : t < 1.6 ? Math.abs(Math.sin(((t - 0.15) / 0.483) * PI)) : 0; return [0.1 * Math.cos(t * 4), BR + (t < 0.15 ? (t / 0.15) * 0.25 : t < 1.6 ? 0.25 + b * (t > 0.63 && t < 1.12 ? 0.95 : 0.6) : 0.25 * (1 - (t - 1.6) / 0.2)), 0.42]; },
  // spesial
  polisi: (u, t) => (t < 1.0 ? [0, 0.95 + 0.25 * seg(t, 0, 0.2) + 0.3 * Math.abs(Math.sin(t * 9)), 0.5] : [0, lerp(1.2, BR, seg(t, 1.0, 1.5)), 0.52]),
  tentara: (u, t, h) => { const k = seg(t, 0, 0.35) * (1 - seg(t, 1.65, 1.95)); return [0, lerp(BR, h + 0.04 + 0.12 * Math.abs(Math.sin(t * 8)), k), lerp(D, 0.04, k) + 0.5 * k * (1 - k) * 2]; },
  dokter: (u, t) => [0.4 * Math.sin(t * 13) * bump(t, 0.5, 1.5), BR + 0.5 * bump(t, 0.5, 1.3), D + 0.25 * Math.cos(t * 13) * bump(t, 0.5, 1.5)],
  koruptor: (u, t) => [0.25 * bump(t, 0.6, 1.3), BR, D],
  bakso: (u, t) => [0.75 * Math.sin(t * 8) * bump(t, 0.35, 1.6), BR + 0.2 * Math.abs(Math.sin(t * 11)) * bump(t, 0.35, 1.6), D + 0.2],
  nasgor: (u, t) => (t < 1.15 ? [0.2, lerp(BR, 1.12, seg(t, 0, 0.3)) + 0.75 * Math.abs(Math.sin(Math.max(0, t - 0.3) * 7.4)), 0.86] : [0.05, lerp(1.1, BR, seg(t, 1.15, 1.55)), 0.62]),
  ketoprak: (u, t) => [0.5 * Math.sin(t * 18) * bump(t, 0.62, 1.4), BR + 0.08 * bump(t, 0.6, 0.8), D + 0.2 + 0.45 * Math.cos(t * 18) * bump(t, 0.62, 1.4)],
  gorengan: () => [0.12, BR, 0.62],
  gojek: (u, t) => { const k = seg(t, 0.15, 0.4) * (1 - seg(t, 1.8, 2.05)); return [0, lerp(BR, 0.98, k), lerp(D, 0.62, k)]; },
  pegawai: (u, t) => [0.16 * Math.sin(t * 24), BR, D + 0.08],
  preman: (u, t) => [0.1, BR, D],
  parkir: (u, t) => [0, BR + 0.55 * Math.abs(Math.sin(t * 6)) * bump(t, 0.2, 1.1), D],
  kost: () => [0, BR, D],
  petani: (u, t) => [0, BR + 1.5 * bump(t, 0.85, 1.5), D + 0.5 * bump(t, 0.6, 1.6)],
  sultan: (u, t) => { const k = seg(t, 0.15, 0.4) * (1 - seg(t, 1.8, 2.05)); return [0, lerp(BR, 0.86, k), lerp(D, 0.95, k)]; },
  lori: (u, t) => { const k = seg(t, 0.15, 0.4) * (1 - seg(t, 1.8, 2.05)); return [0, BR, lerp(D, 1.2, k)]; }, // menggelinding di depan bumper
  menteri: (u, t) => [0.16 * Math.sin(t * 6) * bump(t, 0.1, 1.0), BR, D - 0.06 * bump(t, 0.1, 1.0)], // digulirkan telapak kaki selagi berbicara
  presiden: (u, t) => [0.08 * Math.sin(t * 15), BR, D + 0.06 + 0.16 * bump(t, 0.5, 1.9)],
  kades: (u, t) => [0, BR + 0.3 * Math.abs(Math.sin(t * 7)) * bump(t, 0.1, 1.0), D], // ditimang kaki selagi kedua tangan memukul kentongan
  koki: (u, t) => [0.05, BR + 0.42 * Math.abs(Math.sin(t * 5.2)) * bump(t, 0.05, 1.21), D], // ditimang pelan selagi kedua tangan membagikan ompreng
};
export function ballPath(kind, t, dur, h = 1.75, sd = 1) { const f = JALUR[kind], u = clamp(t / dur, 0, 1); return f ? f(u, t, h, sd) : [0, BR, D]; }
// bola saat digiring biasa: tersentuh kaki bergantian sambil berlari
export const dribble = (run, t) => [0.07 * Math.sin(t * 9) * run, BR, D + 0.02 + run * (0.1 + 0.13 * Math.abs(Math.sin(t * 7)))];
