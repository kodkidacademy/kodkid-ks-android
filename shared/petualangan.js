// Adventure: tiap level melawan satu karakter rahasia di venue rahasia, dengan satu aturan khusus.
// Menang membuka karakter dan venue itu untuk Lawan Bot dan room.
import { CHARS } from './characters.js';
import { ARENAS } from './moves.js';

// bos = karakter rahasia, kawal = dua pemain lawan lainnya, bot = tingkat tim lawan, teman = tingkat bot tim pemain, keduanya termasuk kiper (0 santai, 1 normal, 2 ganas), time = lama pertandingan (detik). Aturan khusus:
// rusuh = tim yang selalu menang RUSUH (1 = lawan), laju = [pemain, lawan] kecepatan Bar Gaya terisi, merah = tim yang setiap pelanggarannya langsung kartu merah, bebas = tim yang pelanggarannya tidak pernah dihukum
export const LEVEL = [
  { bos: 'koki', arena: 'dapur', kawal: ['bakso', 'gorengan'], kiper: 'ketoprak', bot: 1, teman: 0, time: 300, rusuh: 1, aturan: 'Tim Kang Koki selalu menang saat RUSUH, apa pun yang terjadi.', cerita: 'Ribuan ompreng harus matang sebelum jam makan. Kang Koki mau tahu, sekuat apa tim yang ia beri makan.' },
  { bos: 'lori', arena: 'parkiran', kawal: ['gojek', 'parkir'], kiper: 'preman', bot: 1, teman: 0, time: 300, laju: [0.5, 1], aturan: 'Bar Gaya timmu terisi dua kali lebih lambat.', cerita: 'Setiap subuh truk Bang Lori mengantar ribuan ompreng. Siang hari, parkirannya jadi lapangan paling ribut.' },
  { bos: 'kades', arena: 'desa', kawal: ['petani', 'dokter'], kiper: 'polisi', bot: 2, teman: 1, time: 300, merah: 0, aturan: 'Setiap pelanggaran timmu langsung kartu merah.', cerita: 'Di desa ini semua beres lewat gotong royong, termasuk urusan bola. Stempel Om Kades sudah siap mengesahkan siapa juaranya.' },
  { bos: 'menteri', arena: 'kantor', kawal: ['pegawai', 'sultan'], kiper: 'tentara', bot: 2, teman: 1, time: 600, laju: [1, 2], aturan: 'Bar Gaya tim Bung Menteri terisi dua kali lebih cepat.', cerita: 'Jadwal Bung Menteri padat dari pagi sampai malam. Demi main bola, rapat pun dipindah ke lapangan.' },
  { bos: 'presiden', arena: 'istana', kawal: ['tentara', 'polisi'], kiper: 'nasgor', bot: 2, teman: 1, time: 600, bebas: 1, aturan: 'Tim Pak Presiden bebas pelanggaran: wasit tidak pernah menghukum mereka.', cerita: 'Pertandingan puncak di halaman Istana Putih. Pak Presiden ingin tahu siapa juara lapangan sesungguhnya, dan ia turun sendiri untuk mencarinya.' },
];

export const BIASA = CHARS.filter((c) => !c.rahasia), VENUE = ARENAS.filter((a) => !a[3]); // dipakai saat mengundi: yang rahasia tidak pernah muncul sendiri
// tamat = daftar level yang sudah dimenangkan pemain menurut server, misalnya [1, 2]. levelKarakter/levelVenue: 0 = bukan rahasia
export const levelKarakter = (id) => LEVEL.findIndex((l) => l.bos === id) + 1, levelVenue = (id) => LEVEL.findIndex((l) => l.arena === id) + 1;
export const bolehKarakter = (id, tamat = []) => !levelKarakter(id) || tamat.includes(levelKarakter(id)), bolehVenue = (id, tamat = []) => !levelVenue(id) || tamat.includes(levelVenue(id));
export const levelTerbuka = (lv, tamat = []) => lv === 1 || tamat.includes(lv - 1) || tamat.includes(lv);
