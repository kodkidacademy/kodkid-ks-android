// Memeriksa bahwa setiap teks yang tampil ke pemain punya terjemahan Inggris di client/bahasa.js.
import { readFileSync } from 'node:fs';
import { KAMUS } from '../client/bahasa.js';
import { CHARS } from '../shared/characters.js';
import { SPESIAL, TRIK } from '../shared/gaya.js';
import { ARENAS } from '../shared/moves.js';
import { PENUH, MAIN } from '../shared/room.js';
import { NAMA_MEDALI } from '../client/medali.js';
import { LEVEL } from '../shared/petualangan.js';

const baca = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), perlu = new Map(), butuh = (t, asal) => { if (t && /\p{L}{2}/u.test(t)) perlu.set(t, asal); };
const LIT = /'((?:[^'\\]|\\.)*)'/g;
for (const f of ['client/main.js', 'client/ui.js']) {
  const s = baca(f);
  for (const m of s.matchAll(/\btr\(/g)) { // semua literal di argumen pertama, termasuk a ? 'x' : 'y'
    let i = m.index + 3, d = 0, q = null, arg = ''; for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = null; } else if (c === "'" || c === '`') q = c; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (d-- === 0) break; } else if (c === ',' && d === 0) break; arg += c; }
    if (!arg.includes("'k'")) for (const [, t] of arg.matchAll(LIT)) butuh(t, f);
  }
  for (const [, t] of s.matchAll(/toast\('((?:[^'\\]|\\.)*)'/g)) butuh(t, f);
}
const ui = baca('client/ui.js'); for (const [, blok] of ui.matchAll(/\b(?:L|u) = ([^;]+);/g)) for (const [, t] of blok.matchAll(LIT)) butuh(t, 'label tombol');
for (const [, t] of baca('client/jaringan.js').matchAll(/(?:toast\(|msg: |GAGAL = |LAMA = |\?\? |\? )'([^']{8,})'/g)) butuh(t, 'client/jaringan.js');
for (const f of ['server/lobi.js', 'server/index.js']) for (const [, t] of baca(f).matchAll(/(?:msg: |err\()'([^']+)'/g)) butuh(t, f);
for (const [, t] of baca('public/index.html').matchAll(/data-t(?:-aria)?="([^"]+)"/g)) butuh(t, 'index.html');
for (const [, blok] of baca('shared/match.js').matchAll(/const tag = ([^;]+);/g)) for (const [, t] of blok.matchAll(LIT)) if (/^[A-Z ]+$/.test(t)) butuh(t, 'match.js');
for (const c of CHARS) { butuh(c.role, c.id); butuh(c.special, c.id); butuh(SPESIAL[c.id].name, c.id); butuh(SPESIAL[c.id].desc, c.id); }
for (const t of ['Tendangan', 'Lari', 'Tahan']) butuh(t, 'statistik karakter'); for (const t of Object.values(TRIK)) butuh(t.name, 'gaya'); for (const [, n, lengkap, rahasia] of ARENAS) { butuh(n, 'arena'); if (rahasia) butuh(lengkap, 'arena'); } for (const t of ['Merah', 'Biru', PENUH, MAIN]) butuh(t, 'room'); for (const t of ['Merah', 'Biru']) { butuh('Tim ' + t, 'tim'); butuh(`Tim ${t} menang`, 'tim'); }

for (const t of NAMA_MEDALI) butuh(t, 'medali'); for (const L of LEVEL) if (L) { butuh(L.aturan, 'level'); butuh(L.cerita, 'level'); }
const kurang = [...perlu].filter(([t]) => !Object.hasOwn(KAMUS, t)), beda = Object.entries(KAMUS).filter(([a, b]) => (a.match(/\{\d\}/g) ?? []).sort().join() !== (b.match(/\{\d\}/g) ?? []).sort().join()), sisa = Object.keys(KAMUS).filter((t) => !perlu.has(t));
for (const [t, asal] of kurang) console.log(`BELUM DITERJEMAHKAN (${asal}): ${t}`); for (const [t] of beda) console.log(`ISIAN {n} BERBEDA: ${t}`); if (sisa.length) console.log('Tidak terpakai:', sisa.join(' | '));
if (kurang.length || beda.length) process.exit(1); console.log(`Bahasa OK: ${perlu.size} teks.`);
