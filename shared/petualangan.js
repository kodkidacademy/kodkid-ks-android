// Adventure: tiap level melawan satu karakter rahasia di venue rahasia, dengan satu aturan khusus.
// Menang membuka karakter dan venue itu untuk Lawan Bot dan room.
import { CHARS } from './characters.js';
import { ARENAS } from './moves.js';

// bos = karakter rahasia, kawal = dua pemain lawan lainnya, bot = tingkat lawan (0 santai, 1 normal, 2 ganas), teman = tingkat dua rekan setim, target = gol yang mengakhiri pertandingan, ributan = jumlah RUSUH yang pasti terjadi, semangat = Bar Gaya bos terisi sendiri sekian per detik supaya jurusnya sering keluar, gelap = listrik padam kira-kira tiap sekian detik (lampu meredup, kiper telat bereaksi), lipat = Bar Gaya bos terisi sekian kali lebih cepat, modal = skor awal [pemain, lawan]
export const LEVEL = [
  { bos: 'koki', arena: 'dapur', kawal: ['bakso', 'gorengan'], kiper: 'ketoprak', bot: 0, teman: 1, time: 300, target: 3, semangat: 3, aturan: 'Siapa cepat dapat 3 gol, dia menang.', cerita: 'Ribuan ompreng harus matang sebelum jam makan. Kang Koki mau tahu, sekuat apa tim yang ia beri makan.' },
  { bos: 'lori', arena: 'parkiran', kawal: ['gojek', 'parkir'], kiper: 'preman', bot: 0, teman: 1, time: 150, ributan: 2, semangat: 2.5, aturan: 'RUSUH pasti datang dua kali.', cerita: 'Setiap subuh truk Bang Lori mengantar ribuan ompreng. Siang hari, parkirannya jadi lapangan paling ribut.' },
  { bos: 'kades', arena: 'desa', kawal: ['petani', 'dokter'], kiper: 'polisi', bot: 1, teman: 2, time: 180, semangat: 2, gelap: 20, aturan: 'Listrik desa sering padam. Saat gelap, kiper telat bereaksi.', cerita: 'Di desa ini semua beres lewat gotong royong, termasuk urusan bola. Stempel Om Kades sudah siap mengesahkan siapa juaranya.' },
  { bos: 'menteri', arena: 'kantor', kawal: ['pegawai', 'sultan'], kiper: 'tentara', bot: 1, teman: 2, time: 180, lipat: 2, aturan: 'Bar Gaya Bung Menteri terisi dua kali lebih cepat.', cerita: 'Jadwal Bung Menteri padat dari pagi sampai malam. Demi main bola, rapat pun dipindah ke lapangan.' },
  { bos: 'presiden', arena: 'istana', kawal: ['tentara', 'polisi'], kiper: 'nasgor', bot: 2, teman: 2, time: 180, modal: [0, 1], kejar: 4, aturan: 'Kamu mulai tertinggal 0-1 melawan tim Ganas. Selama tertinggal, Bar Gaya timmu terisi jauh lebih cepat.', cerita: 'Pertandingan puncak di halaman Istana Putih. Pak Presiden ingin tahu siapa juara lapangan sesungguhnya, dan ia turun sendiri untuk mencarinya.' },
];

export const BIASA = CHARS.filter((c) => !c.rahasia), VENUE = ARENAS.filter((a) => !a[3]); // dipakai saat mengundi: yang rahasia tidak pernah muncul sendiri
// tamat = daftar level yang sudah dimenangkan pemain menurut server, misalnya [1, 2]. levelKarakter/levelVenue: 0 = bukan rahasia
export const levelKarakter = (id) => LEVEL.findIndex((l) => l.bos === id) + 1, levelVenue = (id) => LEVEL.findIndex((l) => l.arena === id) + 1;
export const bolehKarakter = (id, tamat = []) => !levelKarakter(id) || tamat.includes(levelKarakter(id)), bolehVenue = (id, tamat = []) => !levelVenue(id) || tamat.includes(levelVenue(id));
export const levelTerbuka = (lv, tamat = []) => lv === 1 || tamat.includes(lv - 1) || tamat.includes(lv);
