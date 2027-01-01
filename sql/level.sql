-- Fitur Tantangan Pejabat (aplikasi Android): level yang sudah dimenangkan. Aman dijalankan lebih dari sekali; tabel lama tidak diubah.
-- phpMyAdmin: pilih database game-nya dulu, buka tab SQL, tempel, lalu Kirim. Tabel `players` harus sudah ada.
-- Server juga membuat tabel ini sendiri saat dinyalakan (server/db.js); jaga agar keduanya tetap sama.
CREATE TABLE IF NOT EXISTS level_wins (
  player_id INT UNSIGNED NOT NULL,
  device CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'SHA-256 dari kode acak perangkat',
  level TINYINT UNSIGNED NOT NULL COMMENT '1 = Kang Koki, 2 = Bang Lori, 3 = Om Kades, 4 = Bung Menteri, 5 = Pak Presiden',
  won_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (player_id, device, level),
  CONSTRAINT fk_level_wins_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
