// Pemeriksa skor kiriman tuan rumah. Perangkat pemain tidak bisa dipercaya penuh, jadi yang tidak masuk akal ditolak,
// dan statistik hanya masuk ke pemain yang memang tercatat ikut di room itu.
import { CHAR } from '../shared/characters.js';
import { LEVEL } from '../shared/petualangan.js';

const utuh = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
// anggota: Map nama kecil -> id pemain; lewat: ms sejak pertandingan dimulai menurut server; lv: level Tantangan Pejabat (0 = bukan), aturannya sendiri soal lama dan cara selesai
export function periksa(m, rows, anggota, lewat, lv = 0) {
  if (!m || !Array.isArray(rows) || rows.length !== 8 || !Array.isArray(m.sc) || m.sc.length !== 2) return null;
  const detik = lewat / 1000, [a, b] = m.sc; if (!utuh(m.duration, 6 * 3600) || m.duration < 5 || m.duration > detik + 5) return null; if (!utuh(a, 999) || !utuh(b, 999) || a + b > m.duration / 3 + 2 || !utuh(m.rusuh, 255)) return null;
  const endless = m.endless === true, menang = endless ? null : a > b ? 0 : 1; const L = LEVEL[lv - 1], target = !!L?.target && m.how === 'TARGET GOL' && Math.max(a, b) === L.target;
  if (!endless && (a === b || !(target || ['WAKTU HABIS', 'GOL EMAS'].includes(m.how)) || m.duration < (target ? 20 : (L?.time ?? 180) - 10))) return null;
  if (L && (endless || !rows.some((r) => r?.bot && !r.gk && r.team === 1 && r.char === L.bos) || b < (L.modal?.[1] ?? 0))) return null;
  const slot = new Set(), gol = [0, 0], out = []; for (const r of rows) {
    if (!r || !utuh(r.slot, 7) || slot.has(r.slot) || ![0, 1].includes(r.team) || typeof r.char !== 'string' || !Object.hasOwn(CHAR, r.char)) return null; slot.add(r.slot);
    if (![r.gol, r.assist, r.tepis, r.rebut].every((v) => utuh(v, 999)) || !utuh(r.gaya, 65535) || !utuh(r.dmg, 65535)) return null; gol[r.team] += r.gol;
    const name = String(r.name ?? '').replace(/[^\p{L}\p{N} ()_.-]/gu, '').slice(0, 16), pid = r.bot || r.gk ? null : anggota.get(name.toLowerCase()) ?? null;
    out.push({ slot: r.slot, pid, name, bot: !!r.bot, gk: !!r.gk, char: r.char, team: r.team, won: endless ? null : r.team === menang, gol: r.gol, assist: r.assist, gaya: r.gaya, tepis: r.tepis, rebut: r.rebut, dmg: r.dmg });
  }
  const id = out.map((r) => r.pid).filter(Boolean); if (gol[0] > a || gol[1] > b || new Set(id).size !== id.length) return null;
  return { m: { endless, how: endless ? null : m.how, duration: m.duration, sc: [a, b], rusuh: m.rusuh }, rows: out };
}
