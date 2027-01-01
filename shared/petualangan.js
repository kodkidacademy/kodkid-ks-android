// Adventure: tiap level melawan satu karakter rahasia di venue rahasia, dengan satu aturan khusus.
// Menang membuka karakter dan venue itu untuk Lawan Bot dan room.
import { CHARS } from './characters.js';
import { ARENAS } from './moves.js';

// SEMENTARA untuk uji coba di browser: true = karakter dan venue rahasia langsung bisa dipilih siapa saja.
// Saat Adventure dirilis, isian ini dimatikan dan yang terbuka ditentukan oleh kemenangan pemain yang tersimpan di server.
export const UJI = true;

// bos = karakter rahasia, kawal = dua pemain lawan lainnya, bot = tingkat lawan (0 santai, 1 normal, 2 ganas), teman = tingkat dua rekan setim, target = gol yang mengakhiri pertandingan, ributan = jumlah RUSUH yang pasti terjadi, semangat = Bar Gaya bos terisi sendiri sekian per detik supaya jurusnya sering keluar
export const LEVEL = [
  { bos: 'koki', arena: 'dapur', kawal: ['bakso', 'gorengan'], kiper: 'ketoprak', bot: 0, teman: 1, time: 300, target: 3, semangat: 3, aturan: 'Siapa cepat dapat 3 gol, dia menang.', cerita: 'Ribuan ompreng harus matang sebelum jam makan. Kang Masak mau tahu, sekuat apa tim yang ia beri makan.' },
  { bos: 'lori', arena: 'parkiran', kawal: ['gojek', 'parkir'], kiper: 'preman', bot: 0, teman: 1, time: 150, ributan: 2, semangat: 2.5, aturan: 'RUSUH pasti datang dua kali.', cerita: 'Setiap subuh truk Bang Lori mengantar ribuan ompreng. Siang hari, parkirannya jadi lapangan paling ribut.' },
  null, null, null, // level 3 sampai 5 menyusul
];

export const BIASA = CHARS.filter((c) => !c.rahasia), VENUE = ARENAS.filter((a) => !a[3]); // dipakai saat mengundi: yang rahasia tidak pernah muncul sendiri
export const pilihanKarakter = () => (UJI ? CHARS : BIASA), pilihanVenue = () => (UJI ? ARENAS : VENUE);
