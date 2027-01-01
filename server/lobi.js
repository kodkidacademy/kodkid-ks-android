// Lobi: kode room, perkenalan antar perangkat (signalling WebRTC), dan pencatatan skor.
// Pertandingannya sendiri berjalan di perangkat tuan rumah (shared/room.js) dan tidak pernah melewati server ini.
import { periksa } from './skor.js';
import { LEVEL } from '../shared/petualangan.js';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', JEDA = 120000; // JEDA: berapa lama kode disimpan saat tuan rumah terputus dari server
const rooms = new Map(), laga = new Map(); // kode -> room; kunci tuan rumah -> pertandingan yang sedang berjalan
const kode = () => { let k; do k = Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); while (rooms.has(k)); return k; };
const kunci = (c) => `${c.token}|${c.name.toLowerCase()}`;
export const roomCount = () => rooms.size;
setInterval(() => { for (const [k, l] of laga) if (Date.now() - l.t0 > 6 * 3600e3) laga.delete(k); }, 600e3).unref();

// Koneksi ke server putus. Permainan tetap jalan langsung antar perangkat, jadi room disimpan dulu untuk tuan rumah.
export function putus(c) {
  const r = c.room; if (!r) return; c.room = null;
  if (r.host === c) { r.host = null; r.hapus = setTimeout(() => rooms.delete(r.code), JEDA); r.hapus.unref(); } else { r.tamu.delete(c); r.host?.say({ t: 'pergi', id: c.id }); }
}
export function keluar(c) {
  const r = c.room; if (!r) return; c.room = null; if (r.host !== c) { r.tamu.delete(c); r.host?.say({ t: 'pergi', id: c.id, k: 1 }); return; }
  rooms.delete(r.code); for (const t of r.tamu) t.room = null;
}
// Medali: hanya dari aplikasi Android (c.app), Lawan Bot tanpa room, bukan Endless, dan menang. Tingkat bot dicatat server sejak pertandingan dimulai.
// Tantangan Pejabat: juga hanya dari aplikasi. Levelnya dicatat server sejak awal dan harus berurutan.
async function catat(c, l, h, simpan, beri, tamat) {
  simpan?.(h.m, h.rows); if ((l.bot === null && !l.lv) || !l.pid || h.m.endless) return; const aku = h.rows.filter((r) => !r.bot && !r.gk); if (aku.length !== 1 || aku[0].pid !== l.pid || !aku[0].won) return;
  if (l.lv) { const r = await tamat?.(l.pid, l.perangkat, l.lv); if (r && c.pid === l.pid) c.tamat = r.tamat; return c.say({ t: 'tamat', lv: l.lv, baru: !!r?.baru, tamat: r?.tamat ?? null }); }
  const r = await beri?.(l.pid, l.perangkat, l.bot); if (r && c.pid === l.pid) c.medali = r.medali; c.say({ t: 'medali', level: l.bot, baru: !!r?.baru, medali: r?.medali ?? null });
}
export function pesan(c, m, simpan, beri, tamat) {
  const r = c.room, tuan = r?.host === c; switch (m.t) {
    case 'buka': { // buat room baru, atau sambung lagi ke room yang masih berjalan setelah koneksi putus
      const k = typeof m.code === 'string' && /^[A-Z0-9]{4}$/.test(m.code) ? m.code : null, lama = k && rooms.get(k); if (lama && lama.host === c) return; keluar(c);
      if (lama && !lama.host && lama.kunci === kunci(c)) { clearTimeout(lama.hapus); lama.host = c; c.room = lama; return c.say({ t: 'kode', code: k }); }
      const q = { code: k && !lama ? k : kode(), host: c, kunci: kunci(c), tamu: new Set(), anggota: new Map([[c.name.toLowerCase(), c.pid]]) }; rooms.set(q.code, q); c.room = q; return c.say({ t: 'kode', code: q.code });
    }
    case 'join': {
      const q = rooms.get(String(m.code || '').toUpperCase()); if (!q) return c.say({ t: 'err', msg: 'Room tidak ditemukan. Cek lagi kodenya.' }); if (!q.host) return c.say({ t: 'err', msg: 'Tuan rumah sedang terputus dari server. Coba lagi sebentar.' }); if (q.host === c) return;
      if (q.tamu.size >= 12) return c.say({ t: 'err', msg: 'Room sudah penuh.' }); keluar(c); q.tamu.add(c); q.anggota.set(c.name.toLowerCase(), c.pid); c.room = q; c.say({ t: 'masuk', code: q.code, host: q.host.id }); return q.host.say({ t: 'tamu', id: c.id, name: c.name, medali: c.medali ?? [], tamat: c.tamat ?? [] });
    }
    case 'rtc': { if (!r || !m.d || typeof m.d !== 'object') return; const ke = tuan ? [...r.tamu].find((t) => t.id === m.to) : r.host; return ke?.say({ t: 'rtc', from: c.id, d: m.d }); }
    case 'tolak': case 'lepas': { const t = tuan && [...r.tamu].find((q) => q.id === m.to); if (!t) return; r.tamu.delete(t); t.room = null; if (m.t === 'tolak') t.say({ t: 'tolak', k: String(m.k).slice(0, 10) }); return; }
    case 'keluar': return keluar(c);
    case 'main': laga.set(kunci(c), { bot: c.app && !r && [0, 1, 2].includes(m.bot) ? m.bot : null, lv: c.app && !r && Number.isInteger(m.lv) && LEVEL[m.lv - 1] && (m.lv === 1 || c.tamat?.includes(m.lv - 1)) ? m.lv : 0, pid: c.pid, perangkat: c.perangkat, t0: Date.now(), anggota: tuan ? new Map(r.anggota) : new Map([[c.name.toLowerCase(), c.pid]]) }); return;
    case 'skor': { const l = laga.get(kunci(c)); if (!l) return; laga.delete(kunci(c)); const h = periksa(m.m, m.rows, l.anggota, Date.now() - l.t0, l.lv); if (h) return catat(c, l, h, simpan, beri, tamat); }
  }
}
