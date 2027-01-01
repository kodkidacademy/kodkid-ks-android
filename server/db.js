// MySQL: membuat database & tabel otomatis. Bila MySQL mati, game tetap jalan tanpa statistik dan mencoba lagi berkala.
import mysql from 'mysql2/promise';

const CFG = { host: process.env.DB_HOST || '127.0.0.1', port: +(process.env.DB_PORT || 3306), user: process.env.DB_USER || 'root', password: process.env.DB_PASS || '' };
const NAME = (process.env.DB_NAME || 'ks_game').replace(/[^\w]/g, '');
let pool = null, busy = false, warned = false;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS players (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, nickname VARCHAR(16) NOT NULL UNIQUE,
    wins INT UNSIGNED NOT NULL DEFAULT 0, losses INT UNSIGNED NOT NULL DEFAULT 0, goals INT UNSIGNED NOT NULL DEFAULT 0, assists INT UNSIGNED NOT NULL DEFAULT 0,
    style INT UNSIGNED NOT NULL DEFAULT 0, steals INT UNSIGNED NOT NULL DEFAULT 0, damage INT UNSIGNED NOT NULL DEFAULT 0, play_seconds INT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS matches (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, endless TINYINT(1) NOT NULL DEFAULT 0, finish VARCHAR(20) NULL, score_red SMALLINT UNSIGNED NOT NULL DEFAULT 0, score_blue SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    riots TINYINT UNSIGNED NOT NULL DEFAULT 0, duration INT UNSIGNED NOT NULL DEFAULT 0, played_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, KEY (played_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS match_players (
    match_id INT UNSIGNED NOT NULL, slot TINYINT UNSIGNED NOT NULL, player_id INT UNSIGNED NULL, name VARCHAR(16) NOT NULL, is_bot TINYINT(1) NOT NULL DEFAULT 0, is_keeper TINYINT(1) NOT NULL DEFAULT 0,
    fighter VARCHAR(16) NOT NULL, team TINYINT UNSIGNED NOT NULL, won TINYINT(1) NULL, goals SMALLINT UNSIGNED NOT NULL DEFAULT 0, assists SMALLINT UNSIGNED NOT NULL DEFAULT 0, style INT UNSIGNED NOT NULL DEFAULT 0,
    saves SMALLINT UNSIGNED NOT NULL DEFAULT 0, steals SMALLINT UNSIGNED NOT NULL DEFAULT 0, damage INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (match_id, slot), KEY (player_id),
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE, FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  // medali Lawan Bot di aplikasi Android, milik nama + perangkat (sama dengan sql/medali.sql)
  `CREATE TABLE IF NOT EXISTS medals (
    player_id INT UNSIGNED NOT NULL, device CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'SHA-256 dari kode acak perangkat',
    level TINYINT UNSIGNED NOT NULL COMMENT '0 = perunggu (bot Santai), 1 = perak (Normal), 2 = emas (Ganas)', won_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (player_id, device, level), CONSTRAINT fk_medals_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  // level Tantangan Pejabat yang sudah dimenangkan, milik nama + perangkat (sama dengan sql/level.sql)
  `CREATE TABLE IF NOT EXISTS level_wins (
    player_id INT UNSIGNED NOT NULL, device CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'SHA-256 dari kode acak perangkat',
    level TINYINT UNSIGNED NOT NULL COMMENT '1 = Kang Koki, 2 = Bang Lori, 3 = Om Kades, 4 = Bung Menteri, 5 = Pak Presiden', won_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (player_id, device, level), CONSTRAINT fk_level_wins_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

export async function connect() {
  if (pool || busy) return !!pool; busy = true;
  try {
    const c = await mysql.createConnection({ ...CFG, connectTimeout: 4000 });
    await c.query(`CREATE DATABASE IF NOT EXISTS \`${NAME}\` CHARACTER SET utf8mb4`).catch((e) => { if (!/ACCESS_DENIED/.test(e.code)) throw e; }); await c.end(); // di hosting, database dibuat lewat panel
    const p = mysql.createPool({ ...CFG, database: NAME, connectionLimit: 5 }); for (const t of TABLES) await p.query(t);
    pool = p; warned = false; console.log(`[db] MySQL tersambung: ${NAME}@${CFG.host}:${CFG.port}`);
  } catch (e) { if (!warned) { warned = true; console.warn(`[db] MySQL belum bisa dipakai (${e.code || e.message}). Game tetap jalan tanpa statistik; dicoba lagi tiap 15 detik.`); } }
  busy = false; return !!pool;
}
setInterval(connect, 15000).unref();

async function run(fn, fallback) {
  if (!pool) return fallback;
  try { return await fn(pool); } catch (e) { console.warn('[db]', e.code || e.message); if (['ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ECONNRESET'].includes(e.code)) { pool?.end().catch(() => {}); pool = null; } return fallback; }
}

export const login = (name) => run(async (db) => {
  await db.execute('INSERT INTO players (nickname) VALUES (?) ON DUPLICATE KEY UPDATE last_seen = CURRENT_TIMESTAMP', [name]);
  const [[r]] = await db.execute('SELECT id, wins, losses, goals FROM players WHERE nickname = ?', [name]); return r;
}, null);

// medali: daftar tingkat bot yang sudah dikalahkan, misalnya [0, 2]
export const medali = (pid, device) => run(async (db) => { const [r] = await db.execute('SELECT level FROM medals WHERE player_id = ? AND device = ? ORDER BY level', [pid, device]); return r.map((q) => q.level); }, []);
export const beriMedali = (pid, device, level) => run(async (db) => { // null = gagal disimpan
  const [r] = await db.execute('INSERT IGNORE INTO medals (player_id, device, level) VALUES (?,?,?)', [pid, device, level]), [l] = await db.execute('SELECT level FROM medals WHERE player_id = ? AND device = ? ORDER BY level', [pid, device]);
  return { baru: r.affectedRows > 0, medali: l.map((q) => q.level) };
}, null);

// tamat: daftar level Tantangan Pejabat yang sudah dimenangkan, misalnya [1, 2]; null = tidak bisa dibaca
export const tamat = (pid, device) => run(async (db) => { const [r] = await db.execute('SELECT level FROM level_wins WHERE player_id = ? AND device = ? ORDER BY level', [pid, device]); return r.map((q) => q.level); }, null);
export const beriTamat = (pid, device, level) => run(async (db) => { // null = gagal disimpan
  const [r] = await db.execute('INSERT IGNORE INTO level_wins (player_id, device, level) VALUES (?,?,?)', [pid, device, level]), [l] = await db.execute('SELECT level FROM level_wins WHERE player_id = ? AND device = ? ORDER BY level', [pid, device]);
  return { baru: r.affectedRows > 0, tamat: l.map((q) => q.level) };
}, null);

export const leaderboard = () => run(async (db) => {
  const [r] = await db.query('SELECT nickname, wins, losses, goals, assists, style, damage FROM players WHERE play_seconds > 0 ORDER BY wins DESC, goals DESC, style DESC LIMIT 20'); return r;
}, null);

// rows: [{slot, pid, name, bot, gk, char, team, won (null = endless), gol, assist, gaya, tepis, rebut, dmg}]
export const saveMatch = (m, rows) => run(async (db) => {
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.execute('INSERT INTO matches (endless, finish, score_red, score_blue, riots, duration) VALUES (?,?,?,?,?,?)', [m.endless ? 1 : 0, m.how ?? null, m.sc[0], m.sc[1], Math.min(255, m.rusuh), Math.round(m.duration)]);
    for (const p of rows) {
      const won = p.won === null ? null : p.won ? 1 : 0;
      await c.execute('INSERT INTO match_players (match_id, slot, player_id, name, is_bot, is_keeper, fighter, team, won, goals, assists, style, saves, steals, damage) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [r.insertId, p.slot, p.pid ?? null, p.name, p.bot ? 1 : 0, p.gk ? 1 : 0, p.char, p.team, won, p.gol, p.assist, p.gaya, p.tepis, p.rebut, p.dmg]);
      if (p.pid) await c.execute('UPDATE players SET wins = wins + ?, losses = losses + ?, goals = goals + ?, assists = assists + ?, style = style + ?, steals = steals + ?, damage = damage + ?, play_seconds = play_seconds + ? WHERE id = ?', [won === 1 ? 1 : 0, won === 0 ? 1 : 0, p.gol, p.assist, p.gaya, p.rebut, p.dmg, Math.round(m.duration), p.pid]);
    }
    await c.commit(); return true;
  } catch (e) { await c.rollback().catch(() => {}); throw e; } finally { c.release(); }
}, false);
