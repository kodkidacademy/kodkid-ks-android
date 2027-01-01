# Kunuha Street Soccer

Game sepak bola jalanan 3D multiplayer, 4 lawan 4. Babylon.js di browser dan aplikasi Android. Pertandingan berjalan di perangkat pemain; server Node.js + MySQL hanya mengurus kode room dan statistik.

## Cara bermainnya

- **Tim**: 3 pemain (manusia atau bot) + 1 kiper yang selalu bot. Satu room maksimal 6 manusia; slot kosong otomatis diisi bot. Karakter kiper dipilih sebelum bertanding, atau diacak. Di room, tuan rumah boleh memilih kiper kedua tim, tamu hanya kiper timnya sendiri. Kiper menerjang (merebut atau sleding) lawan yang membawa bola ke dalam lingkaran gawangnya; reaksi, laju, dan peluang berhasilnya mengikuti tingkat kesulitan bot.
- **Bahasa**: Inggris atau Indonesia. Sebelum pemain memilih, aplikasi Android memakai Indonesia bila negara HP-nya Indonesia (SIM, jaringan, zona waktu, lalu wilayah HP), selain itu Inggris; browser mulai dengan Inggris. **Rompi tim** bisa dimatikan. Di room, keduanya hanya diatur tuan rumah dan berlaku untuk semua pemain.
- **Tidak ada bola keluar**: lapangan dikelilingi pagar dan bola selalu memantul.
- **Gaya**: enam gaya dimiliki semua karakter (Gunting Ganda, Putar Marseille, Elastis, Kolong Jembatan, Pelangi, Timang Keliling Dunia). Setiap gaya yang berhasil mengisi Bar Gaya.
- **Gaya spesial**: saat Bar Gaya penuh, tiap karakter punya trik khas sendiri. Setelah trik itu, tembakan berikutnya dalam 6 detik menjadi tembakan super.
- **Pelanggaran**: sleding yang mengenai kaki sebelum bola (biasanya dari belakang) berbuah kartu kuning dan tendangan bebas. Dua kuning, atau menjatuhkan lawan yang tinggal berhadapan dengan kiper, berarti kartu merah: keluar 60 detik jam main. Tidak berlaku saat RUSUH; yang sedang dihukum pun ikut turun.
- **RUSUH!**: sewaktu-waktu pertandingan pecah jadi tawuran 30 detik memakai jurus gulat KW. Jam berhenti dan skor tidak berubah. Tim dengan serangan terbanyak mendapat tambahan Bar Gaya.
- **Akhir laga**: 3, 5, atau 10 menit. Kalau seri, lanjut gol emas. **Endless** berjalan tanpa batas waktu sampai tuan rumah mengakhirinya.
- **Medali** (khusus aplikasi Android): menang di Lawan Bot memberi perunggu (Santai), perak (Normal), atau emas (Ganas). Tidak berlaku untuk Endless dan room. Diberikan server dan disimpan di tabel `medals` per nama + perangkat, jadi internet harus menyala saat pertandingan dimulai dan selesai. Pemain lain di room, termasuk yang di browser, ikut melihatnya. Tabelnya dibuat otomatis; skrip manualnya `sql/medali.sql`.
- **Tantangan Pejabat** (khusus aplikasi Android, di kode disebut Adventure): lima level berurutan melawan karakter rahasia di venue rahasia, masing-masing dengan aturan khusus (`shared/petualangan.js`): 1 tim Kang Koki selalu menang RUSUH, 2 Bar Gaya tim pemain terisi setengah kecepatan, 3 setiap pelanggaran tim pemain langsung kartu merah, 4 Bar Gaya tim Bung Menteri terisi dua kali lebih cepat, 5 tim Pak Presiden bebas pelanggaran. Lawan level 1-2 bot Normal, level 3-5 Ganas. Bot tim pemain (termasuk kiper) Santai di level 1-2, Normal di level 3-5. Pertandingannya 5 menit di level 1-3, 10 menit di level 4-5. Menang membuka level berikutnya, sekaligus karakter dan venue itu untuk Lawan Bot dan room. Wajib internet: kemenangan disimpan server di tabel `level_wins` per nama + perangkat (dibuat otomatis; skrip manualnya `sql/level.sql`), dan iklan tampil setelah tiap level. Di browser, karakter dan venue rahasia tampak terkunci. Khusus di `localhost` semuanya terbuka untuk uji coba; buka `/#terkunci` untuk melihat keadaan pemain browser.
- **Arena**: Gedung, Gunung, Pantai, atau Acak. Yang berubah hanya latar dan penonton.

## Kontrol

| Tombol | Membawa bola | Tanpa bola | Saat RUSUH |
| --- | --- | --- | --- |
| W A S D / panah | Lari | Lari | Lari |
| Shift (tahan) | Jalan pelan | Jalan pelan | Jalan pelan |
| J | Tembak | Tahan: pepet lalu rebut; sundul atau salto saat dapat umpan lambung | Pukul |
| K | Oper | Minta bola | Banting |
| L | Umpan lambung | Jaga (tahan) | Tangkis (tahan) |
| I | Gaya (arah menentukan jenisnya) | Sleding atau salto | Ambil barang, pin |
| Spasi | Gaya spesial | - | Jurus gulat |
| M | Timang | Ejek | Ejek |

Gamepad dan layar sentuh juga didukung. Di HP, mainkan dalam posisi mendatar.

## Main bareng satu WiFi

- **Lawan Bot** berjalan sepenuhnya di perangkat sendiri. Di aplikasi Android bisa tanpa internet (hasilnya tidak tercatat).
- **Buat Room** hanya ada di aplikasi Android; di browser pemain bisa Lawan Bot dan Gabung. Pertandingan berjalan di HP pembuat room (tuan rumah). Pemain lain, di browser maupun aplikasi, tersambung langsung ke perangkat itu lewat WebRTC DataChannel. Semua harus memakai WiFi atau hotspot yang sama.
- Server pusat hanya dipakai untuk membuka game, kode room, perkenalan awal antar perangkat, dan mencatat skor akhir. Nama boleh sama dengan pemain lain (di satu room diberi nomor), tetapi statistik dicatat per nama. Selama pertandingan tidak ada data yang lewat server; kalau server terputus, pertandingan tetap jalan.
- Kalau tuan rumah keluar, room ditutup untuk semua. Layar tuan rumah jangan dikunci.
- Kalau tidak bisa tersambung: WiFi tamu, kantor, atau sekolah kadang melarang perangkat saling terhubung. Pakai hotspot HP.

## Menjalankan

1. Nyalakan **MySQL** di XAMPP Control Panel. Database `ks_game` dan tabelnya dibuat otomatis. Tanpa MySQL game tetap jalan, hanya statistik yang tidak tersimpan.
2. Klik dua kali `mulai.bat`, atau jalankan `npm install` lalu `npm start`.
3. Buka `http://localhost:3002`. Alamat untuk HP di WiFi yang sama tercetak di jendela server.

Port dan akun MySQL diatur lewat file `.env` (contoh: `.env.example`).

## Aplikasi Android

Butuh Android Studio (sudah termasuk Java dan SDK).

- **Uji coba**: `npm run app -- http://IP-LAPTOP:3002` menghasilkan `kunuha-uji.apk`. Salin ke HP lalu pasang. Alamat server tertanam di aplikasi; kalau alamatnya berubah, bangun ulang.
- **Server sungguhan**: `npm run app` menanam `https://ks.kodkid.net` (bisa diganti lewat `APP_SERVER` di `.env`).
- **Play Store**: `npm run app -- --rilis` menghasilkan `kunuha-rilis.aab`. Buat dulu kunci tanda tangan, simpan `android/kunci.properties` berisi `berkas=...`, `sandi=...`, `alias=...`, dan cadangkan kuncinya di tempat aman. Naikkan `versionCode` di `android/app/build.gradle` setiap mengunggah.
- **Iklan (AdMob)**: iklan layar penuh tampil saat hasil pertandingan ditutup, atau saat pemain keluar sebelum pertandingan selesai; hanya di aplikasi (`IklanPlugin.java`). Id aplikasi AdMob ada di `AndroidManifest.xml`, unit iklan di `android/app/build.gradle`. `kunuha-uji.apk` selalu memakai iklan contoh dari Google, hanya versi rilis yang memakai unit asli. `public/app-ads.txt` harus bisa dibuka di domain yang ditulis sebagai situs developer di Play Store.
- Id aplikasi `com.kodkid.kunuhastreetsoccer` tidak bisa diganti lagi setelah terbit.
- Setelah mengubah `client/`, `shared/`, atau `public/`, bangun ulang aplikasinya. Versi aplikasi dan versi browser sebaiknya sama.

## Struktur

| Folder | Isi |
| --- | --- |
| `shared/` | Aturan main: pertandingan, room (`room.js`), gulat, bot, data karakter, gaya |
| `server/` | HTTP, kode room dan perkenalan antar perangkat (`lobi.js`), pemeriksa skor (`skor.js`), MySQL |
| `client/` | Tampilan: animasi, arena, kamera, suara, menu; sambungan antar pemain (`jaringan.js`) |
| `android/` | Proyek aplikasi Android (Capacitor) |
| `tools/` | Bundler, uji simulasi, paket cPanel, pembangun aplikasi Android, penghalus model karakter (`haluskan.js`) |
| `public/` | Hasil jadi yang dikirim ke browser |

## Mengubah sesuatu

- Model karakter: `public/assets/chars-r/` (realistis). Model kocak disimpan di `model-kocak/` dan tidak ikut dikirim; cara memakainya lagi tertulis di `client/body.js`.
- Desain tanpa leher: `npm run build` membuat `public/assets/chars-t/` dari `chars-r/` (desain asli, tidak diubah). Untuk kembali ke desain dengan leher, ubah `LEHER` di `shared/rig.js` menjadi `true`, lalu `npm run build`.
- Ukuran lapangan, durasi RUSUH, dan kekuatan tendangan: `shared/moves.js`.
- Gaya dan gaya spesial (durasi, jangkauan, efek, lintasan bola): `shared/gaya.js`. Gerak badannya: `client/clipsbola.js`. Setelah mengubah gerakan, jalankan `node tools/kakitest.js` untuk memeriksa kaki yang terpelintir, menyilang, atau melompat.
- Kecepatan, tendangan, dan tahan tiap karakter: `shared/characters.js`.
- Kepintaran bot: `shared/bot.js`. Kiper: `shared/match.js`, kemampuannya per tingkat di `KIPER_LV` (`shared/moves.js`).
- Latar arena: `client/arena.js` (`RAMAI` = bagian bangku yang terisi). Rompi tim: `client/rompi.js`.
- Teks dan bahasa: teks asli berbahasa Indonesia dibungkus `tr('...')`, terjemahannya di `client/bahasa.js`, isi Cara main di `client/bantuan.js`. `npm test` memberi tahu kalau ada teks yang belum diterjemahkan.
- Ikon dan gambar pembuka: gambar asli di `android/gambar/` (`icon3.png` dengan lapisan `icon3-depan.png` dan `icon3-latar.png`, serta `splash3.jpg`), versi kecilnya di `public/ikon/`, `public/splash.webp`, dan `android/app/src/main/res/mipmap-*`.
- Aturan kartu (`KAKI`, `HUKUMAN`, `RAWAN`): `shared/moves.js`.
- Suara perkenalan tim (`start`), gol (`goal`), dan pengumuman pemenang (`winner`): rekaman asli di `suara-asli/`, yang dipakai game di `public/assets/suara/`.
- Suara penonton hanya terbuka lewat `audio.sorak(detik)`: kick off pertama, gol, RUSUH, pelanggaran.
- Setelah mengubah `client/` atau `shared/`: `npm run build`, lalu jalankan ulang server.
- Uji otomatis room, skor, dan pertandingan bot: `npm test`.

## Memasang di VPS

Salin folder ini, jalankan `npm install && npm start` (pakai pm2 atau systemd supaya tetap hidup), isi `.env`, lalu arahkan domain lewat Nginx dengan header `Upgrade` aktif untuk `/ws`. Pakai HTTPS supaya layar penuh berfungsi dan aplikasi Android versi rilis bisa tersambung. Buat akun MySQL khusus, jangan `root` tanpa password.

## Memasang di cPanel (shared hosting)

Butuh menu **Setup Node.js App** (Node 20.12 ke atas) dan WebSocket. `npm run cpanel` membuat `kunuha-cpanel.zip`. Ekstrak ke folder aplikasi di luar document root subdomain, pakai `app.cjs` sebagai startup file, isi `DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME` sebagai environment variable, lalu klik Run NPM Install dan Restart.
