// Ukuran lapangan, aturan, dan data gerakan. Dipakai server (simulasi) dan client (animasi), jadi waktunya selalu sama.
export const TICK = 30;
export const HL = 10.5, HW = 6.2;  // setengah panjang (arah gawang, sumbu x) & setengah lebar lapangan (sumbu z)
export const GW = 1.55, GH = 2.0, GD = 1.1; // gawang: setengah lebar, tinggi, kedalaman
export const ROOF = 5.5;           // jaring atap: bola tidak pernah keluar
export const BR = 0.16;            // jari-jari bola
export const GRAV = 12;
export const RADIUS = 0.33;
export const LOCK_D = 0.74;        // jarak saat saling cengkeram
export const FIELD = 6;            // 6 pemain lapangan (0-2 merah, 3-5 biru) + 2 kiper (6 merah, 7 biru)

// lama tiap babak (detik)
export const T_MASUK = 8, T_SIAP = 1.7, T_GOL = 5.2, T_RICUH = 2.4, T_RUSUH = 30, T_BUBAR = 2.6, T_LANGGAR = 3.8, T_KARTU = 1.3; // T_KARTU: saat kartu diangkat di tengah babak pelanggaran
export const RUSUH_METER = 60;     // isi bar jurus saat RUSUH dimulai
export const RUSUH_BONUS = 35;     // tambahan Bar Gaya untuk tim pemenang perkelahian

export const T_OPER = 2.5;         // paling lama penerima operan diarahkan otomatis ke bola (detik)

// ---------- pelanggaran
export const KAKI = 0.2;           // sleding kotor: kaki lawan lebih dekat daripada bola sejauh ini (meter), jadi yang kena duluan kakinya
export const HUKUMAN = 60;         // lama keluar lapangan akibat kartu merah (detik jam main)
export const RAWAN = 4.5;           // menjatuhkan lawan sedekat ini dari gawang sendiri tanpa kawan yang menutup = langsung merah
export const JARAK_BEBAS = 2.8;    // jarak lawan saat tendangan bebas

export const ARENAS = [['gedung', 'Gedung', 'Gedung Olahraga Kunuha'], ['gunung', 'Gunung', 'Lereng Gunung Sejuk'], ['pantai', 'Pantai', 'Pantai Kunuha'], ['dapur', 'Dapur', 'Dapur Gizi', 1], ['parkiran', 'Parkiran', 'Parkiran Truk', 1], ['desa', 'Desa', 'Balai Desa Kunuha', 1], ['kantor', 'Kantor', 'Halaman Kantor Menteri', 1], ['istana', 'Istana', 'Halaman Istana Putih', 1]]; // [id, label menu, nama lengkap, 1 = rahasia (Adventure)]

// ---------- gerakan bola: dur = lama, hit = saat bola lepas / kena
export const SEPAK = { tembak: { dur: 0.52, hit: 0.2 }, oper: { dur: 0.36, hit: 0.12 }, lambung: { dur: 0.46, hit: 0.17 }, super: { dur: 0.95, hit: 0.5 } };
export const UDARA = { sundul: { dur: 0.62, hit: 0.2, y: 1.72 }, voli: { dur: 0.7, hit: 0.2, y: 0.75 }, salto: { dur: 1.3, hit: 0.34, y: 1.6 } };
export const REBUT = { dur: 0.46, hit: 0.14, range: 1.12 };
// Kiper: LINGKAR = jari-jari setengah lingkaran di depan gawang. Lawan yang membawa bola ke dalamnya diterjang.
// kaget = jeda bereaksi (detik), lari = laju mengejar, berhasil = peluang rebutan bersih, sleding = peluang memilih meluncur daripada merebut, pulih = jeda setelah gagal
export const LINGKAR = 3.3, KIPER_LV = [{ kaget: 0.35, lari: 3.2, berhasil: 0.4, sleding: 0.35, pulih: 1.4 }, { kaget: 0.2, lari: 4, berhasil: 0.62, sleding: 0.45, pulih: 1 }, { kaget: 0.05, lari: 4.8, berhasil: 0.85, sleding: 0.5, pulih: 0.6 }]; // Santai, Normal, Ganas
export const SLEDING = { dur: 1.05, aktif: 0.5, range: 0.95, v: 6.6 };
export const TEPIS = { dur: 1.15, pendek: 0.75, jauh: 0.8 };

// dur = lama, hit = saat kena, range = jangkauan, r = reaksi lawan (light | heavy | launch), at = bagian yang kena
export const STRIKES = {
  jab: { dur: 0.4, hit: 0.14, range: 1.12, dmg: 3, r: 'light', at: 'head', step: 0.9 },
  hook: { dur: 0.48, hit: 0.18, range: 1.12, dmg: 4, r: 'light', at: 'side', step: 1.1 },
  upper: { dur: 0.72, hit: 0.27, range: 1.12, dmg: 7, r: 'heavy', at: 'chin', step: 1.4 },
  kick: { dur: 0.66, hit: 0.28, range: 1.3, dmg: 6, r: 'light', at: 'gut', step: 0.8 },
  line: { dur: 0.75, hit: 0.2, range: 1.3, dmg: 9, r: 'launch', at: 'head', step: 4.2 },
  dkick: { dur: 1.35, hit: 0.32, range: 1.5, dmg: 11, r: 'launch', at: 'head', step: 4.4 },
  stomp: { dur: 0.6, hit: 0.28, range: 1.2, dmg: 4, r: 'down', at: 'gut', step: 0.4 },
  elbow: { dur: 1.35, hit: 0.62, range: 1.35, dmg: 10, r: 'down', at: 'gut', step: 1.2 },
  wswing: { dur: 0.78, hit: 0.34, range: 1.55, dmg: 1, r: 'heavy', at: 'side', step: 1.0 },
  wsmash: { dur: 0.9, hit: 0.42, range: 1.5, dmg: 1.25, r: 'launch', at: 'head', step: 1.2 },
  knee: { dur: 0.42, hit: 0.18, range: 9, dmg: 4, r: 'hold', at: 'gut', step: 0 },
};


// Bantingan berpasangan. a/v: posisi akhir relatif penyerang (x kanan, z depan, yaw derajat), face 'u' telentang / 'd' tengkurap
export const PAIRS = {
  slam: { name: 'Body Slam', dur: 1.75, hit: 1.2, dmg: 13, v: { x: 0, z: 0.95, yaw: 270, face: 'u' } },
  choke: { name: 'Chokeslam', dur: 1.8, hit: 1.25, dmg: 15, v: { x: 0, z: 1.1, yaw: 180, face: 'u' } },
  suplex: { name: 'Suplex', dur: 1.85, hit: 1.45, dmg: 15, a: { x: 0, z: -0.5, yaw: 0, face: 'u' }, v: { x: 0, z: -1.95, yaw: 180, face: 'u' } },
  ddt: { name: 'DDT', dur: 1.3, hit: 0.88, dmg: 13, a: { x: 0, z: -0.45, yaw: 0, face: 'u' }, v: { x: 0.28, z: 0.2, yaw: 180, face: 'd' } },
  pile: { name: 'Piledriver', dur: 2.15, hit: 1.35, dmg: 17, v: { x: 0, z: 1.05, yaw: 180, face: 'd' } },
  cutter: { name: 'Cutter', dur: 1.25, hit: 0.8, dmg: 13, a: { x: 0, z: -0.2, yaw: 180, face: 'u' }, v: { x: 0.12, z: 1.15, yaw: 180, face: 'd' } },
  german: { name: 'German Suplex', dur: 1.6, hit: 1.15, dmg: 16, back: true, a: { x: 0, z: -0.35, yaw: 0, face: 'u' }, v: { x: 0, z: -1.95, yaw: 0, face: 'd' } },
};

export const SPECIALS = {
  polisi: { dur: 2.2 }, tentara: { dur: 1.9 }, dokter: { dur: 1.6 }, koruptor: { dur: 1.5 }, bakso: { dur: 1.8 },
  nasgor: { dur: 1.85 }, ketoprak: { dur: 1.75 }, gorengan: { dur: 1.4 }, gojek: { dur: 2.6 }, pegawai: { dur: 2.5 },
  preman: { dur: 2.2 }, parkir: { dur: 2.3 }, kost: { dur: 1.9 }, petani: { dur: 1.9 }, sultan: { dur: 2.6 }, koki: { dur: 2.0 }, lori: { dur: 2.6 }, kades: { dur: 2.0 }, menteri: { dur: 2.5 }, presiden: { dur: 2.4 },
};

// big = dipukul dari atas dua tangan; uses = tahan berapa pukulan
export const ITEMS = {
  kursi: { name: 'Kursi Lipat', dmg: 11, uses: 4, big: true, snd: 'besi' },
  gas: { name: 'Gas Melon 3 Kg', dmg: 16, uses: 5, big: true, snd: 'gong' },
  panci: { name: 'Panci', dmg: 9, uses: 5, big: false, snd: 'besi' },
  bambu: { name: 'Pikulan Bambu', dmg: 10, uses: 4, big: false, snd: 'kayu' },
};

// lama state yang waktunya tetap
export const DUR = { hit: 0.42, heavy: 0.62, fall: 0.78, getup: 0.95, pick: 0.45, throw: 0.5, taunt: 2.0, miss: 0.5, kickout: 0.6, shove: 0.5, greed: 2.5, makan: 1.9, hadang: 2, rapat: 1.6, freeze: 1.7, kecoh: 0.85 };
