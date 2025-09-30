require("dotenv").config();
const bcrypt = require("bcrypt");
const { db } = require("../lib/db");

async function initializeDatabase() {
  const connection = await db.getConnection();
  try {
    // 1. divisions
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS divisions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE
      )
    `);

    // 2. witels
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS witels (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        division_id INT NOT NULL,
        UNIQUE(name, division_id),
        FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE CASCADE
      )
    `);

    // 3. users
    await connection.execute(`
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('user','admin') NOT NULL DEFAULT 'user',
  division_id INT,
  witel_id INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  username VARCHAR(100),
  gender VARCHAR(20) DEFAULT 'none',
  location VARCHAR(100),
  nik VARCHAR(100),
  job_position VARCHAR(100),
  trex TEXT,
  reset_token VARCHAR(255),
  reset_token_expiry DATETIME,
  profile_picture VARCHAR(255),
  is_sso TINYINT(1) DEFAULT 0,
  FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE SET NULL,
  FOREIGN KEY (witel_id) REFERENCES witels(id) ON DELETE SET NULL
)
    `);

    // === user_scores (opsional histori; tanpa elearning_type) ===
await connection.execute(`
CREATE TABLE IF NOT EXISTS user_scores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  event_tag VARCHAR(255),
  elearning_id VARCHAR(64) NOT NULL,
  elearning_type VARCHAR(64) NOT NULL DEFAULT '',
  score INT NOT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uniq_user_evt_eid_etype (user_id, event_tag, elearning_id, elearning_type)
)
`);

const [usCols] = await connection.query("SHOW COLUMNS FROM user_scores");
const usCol = Object.fromEntries(usCols.map(c => [c.Field, c]));
if (!usCol.elearning_type) {
  await connection.query(`ALTER TABLE user_scores ADD COLUMN elearning_type VARCHAR(64) NOT NULL DEFAULT '' AFTER elearning_id`);
  console.log("✅ user_scores.elearning_type ditambahkan.");
} else if (usCol.elearning_type.Null === "YES" || (usCol.elearning_type.Default ?? null) !== "") {
  await connection.query(`UPDATE user_scores SET elearning_type = '' WHERE elearning_type IS NULL`);
  await connection.query(`ALTER TABLE user_scores MODIFY COLUMN elearning_type VARCHAR(64) NOT NULL DEFAULT ''`);
  console.log("✅ user_scores.elearning_type diset NOT NULL DEFAULT ''.");
}
const [usIdx] = await connection.query("SHOW INDEX FROM user_scores");
const hasRightUnique = usIdx.some(i => i.Key_name === "uniq_user_evt_eid_etype" && i.Non_unique === 0);
if (!hasRightUnique) {
  const uniques = [...new Set(usIdx.filter(i => i.Non_unique === 0 && i.Key_name !== 'PRIMARY').map(i => i.Key_name))];
  for (const k of uniques) {
    await connection.query(`ALTER TABLE user_scores DROP INDEX \`${k}\``);
    console.log(`ℹ️ Drop unique index '${k}'.`);
  }
  await connection.query(`
    ALTER TABLE user_scores
    ADD UNIQUE KEY uniq_user_evt_eid_etype (user_id, event_tag, elearning_id, elearning_type)
  `);
  console.log("✅ Tambah unique key uniq_user_evt_eid_etype.");
}
    // 4. seed divisions & witels
    const divisionsData = [
      { name: 'Divisi Telkom Regional 1' },
      { name: 'Divisi Telkom Regional 2' },
      { name: 'Divisi Telkom Regional 3' },
      { name: 'Divisi Telkom Regional 4' },
      { name: 'Divisi Telkom Regional 5' }
    ];
    const witelsData = {
      'Divisi Telkom Regional 1': ['WITEL ACEH', 'WITEL SUMUT', 'WITEL RIAU', 'WITEL SUMBAR JAMBI', 'WITEL SUMBAGSEL', 'WITEL LAMPUNG BENGKULU'],
      'Divisi Telkom Regional 2': ['WITEL BANTEN', 'WITEL JAKARTA INNER', 'WITEL JAKARTA CENTRUM', 'WITEL JAKARTA OUTER', 'WITEL PRIANGAN BARAT', 'WITEL BEKASI KARAWANGAN', 'WITEL BANDUNG', 'WITEL PRIANGAN TIMUR'],
      'Divisi Telkom Regional 3': ['WITEL SURAMADU', 'WITEL JATIM TIMUR', 'WITEL JATIM BARAT', 'WITEL BALI', 'WITEL NUSA TENGGARA', 'WITEL SEMARANG JATENG UTARA', 'WITEL YOGYA JATENG SELATAN', 'WITEL SOLO JATENG TIMUR'],
      'Divisi Telkom Regional 4': ['WITEL BALIKPAPAN', 'WITEL KALBAR', 'WITEL KALSELTENG', 'WITEL KALTIMTARA'],
      'Divisi Telkom Regional 5': ['WITEL SULBAGSEL', 'WITEL SULBAGTENG', 'WITEL SUMALUT', 'WITEL PAPUA', 'WITEL PAPUA BARAT']
    };

    for (const division of divisionsData) {
      await connection.execute(`
        INSERT INTO divisions (name) VALUES (?)
        ON DUPLICATE KEY UPDATE name = name
      `, [division.name]);

      const [divisionRows] = await connection.execute(`
        SELECT id FROM divisions WHERE name = ?
      `, [division.name]);
      const divisionId = divisionRows[0].id;

      for (const witel of witelsData[division.name]) {
        const [existing] = await connection.execute(`
          SELECT 1 FROM witels WHERE name = ? AND division_id = ?
        `, [witel, divisionId]);
        if (existing.length === 0) {
          await connection.execute(`
            INSERT INTO witels (name, division_id) VALUES (?, ?)
          `, [witel, divisionId]);
        }
      }
    }

    // 5. optional columns di users
    const [columns] = await connection.query("SHOW COLUMNS FROM users");
    const columnNames = columns.map(col => col.Field);
    const addColumn = async (name, type) => {
      if (!columnNames.includes(name)) {
        await connection.query(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
        console.log(`✅ Kolom '${name}' ditambahkan ke tabel users.`);
      }
    };
    await addColumn("username", "VARCHAR(100)");
    await addColumn("gender", "VARCHAR(20) DEFAULT 'none'");
    await addColumn("location", "VARCHAR(100)");
    await addColumn("nik", "VARCHAR(100)");
    await addColumn("job_position", "VARCHAR(100)");
    await addColumn("trex", "TEXT");
    await addColumn("reset_token", "VARCHAR(255)");
    await addColumn("reset_token_expiry", "DATETIME");
    await addColumn("profile_picture", "VARCHAR(255)");
    await addColumn("is_sso", "TINYINT(1) DEFAULT 0");

    // 6. feedback
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS feedback (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        rating INT NOT NULL,
        message TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // 7. badges
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS badges (
        id INT AUTO_INCREMENT PRIMARY KEY,
        label VARCHAR(255) NOT NULL,
        description TEXT,
        image_url VARCHAR(255)
      )
    `);

    // 8. user_badges
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS user_badges (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        badge_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (badge_id) REFERENCES badges(id) ON DELETE CASCADE
      )
    `);

    // 9. admin default
    const [adminRows] = await connection.execute(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
    if (adminRows.length === 0) {
      const hashedPassword = await bcrypt.hash("admin123", 10);
      await connection.execute(`
        INSERT INTO users (name, email, password, role)
        VALUES ('Admin', 'admin@example.com', ?, 'admin')
      `, [hashedPassword]);
      console.log("✅ Akun admin default berhasil dibuat.");
    }

    // 10. seed badges
    const [badgeRows] = await connection.query("SELECT COUNT(*) AS count FROM badges");
    if (badgeRows[0].count === 0) {
      await connection.query(`
        INSERT INTO badges (label, description, image_url)
        VALUES 
          ('Consultative Master', 'Kamu sudah berada di level tertinggi! Konsisten menjaga standar consultative selling di setiap tahap membuatmu layak jadi mentor dan panutan bagi yang lain.', 'https://iili.io/3bjhR72.md.png'),
          ('Strategic Challenger', 'Kamu selalu gesit dan penuh inisiatif. Strategi yang kamu jalankan kuat dan berdampak, walau masih ada sedikit ruang untuk penyempurnaan di beberapa area.', 'https://iili.io/3bjhAdl.png'),
          ('Engaged Collaborator', 'Kamu menunjukkan komitmen yang kuat untuk terus bertumbuh. Ayo asah lagi teknik consultative sellingmu agar makin mantap di semua lini!', 'https://iili.io/3bjhTg4.png'),
          ('Learning Advocate', 'Kamu sedang membangun fondasi yang baik. Terus belajar dan kembangkan kemampuanmu potensi  besarmu siap untuk ditingkatkan!', 'https://iili.io/3bjhI1f.png')
      `);
      console.log("✅ Data awal badges ditambahkan.");
    }

    // 11. players
    await connection.execute(`
CREATE TABLE IF NOT EXISTS players (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  -- meta elearning (dibaca dari cookie /sso)
  event_tag VARCHAR(255) NULL,
  elearning_id VARCHAR(64) NULL,
  elearning_type VARCHAR(64) NULL,

  game_stage_progress VARCHAR(50),
  target_company_selected VARCHAR(255),
  ivca_company_result TEXT,

  prospecting_and_profiling_score INT DEFAULT 0,
  rapport_score INT DEFAULT 0,
  probing_score INT DEFAULT 0,
  solution_score INT DEFAULT 0,
  objection_and_closing_score INT DEFAULT 0,

  scenario_json JSON,
  last_stage VARCHAR(255) NULL,
  last_score INT NULL,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_update TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_players_user_event (user_id, event_tag),
  INDEX idx_players_last_update (last_update)
)
    `);

    // 12. player_journals
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS player_journals (
        id INT AUTO_INCREMENT PRIMARY KEY,
        player_id INT NOT NULL,
        game_stage VARCHAR(50),
        content TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
      )
    `);

    // 13. scenes
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS scenes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        scene_identity VARCHAR(50) UNIQUE,
        stage VARCHAR(50),
        scene_progress VARCHAR(50),
        introduction_story TEXT,
        knowledge_gain TEXT,
        agent_ai_hint TEXT
      )
    `);

    // 14. dialogues
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS dialogues (
        id INT AUTO_INCREMENT PRIMARY KEY,
        scene_id INT NOT NULL,
        speaker_name VARCHAR(50),
        narration_text TEXT,
        FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE
      )
    `);

    // 15. decisions
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS decisions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        scene_id INT NOT NULL,
        question TEXT,
        FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE
      )
    `);

    // 16. decision_options
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS decision_options (
        id INT AUTO_INCREMENT PRIMARY KEY,
        decision_id INT NOT NULL,
        option_text TEXT,
        score INT,
        next_scene_identity VARCHAR(50),
        FOREIGN KEY (decision_id) REFERENCES decisions(id) ON DELETE CASCADE
      )
    `);

    // 17. scenario_json di players
    const [sceneCols] = await connection.query("SHOW COLUMNS FROM players");
    const sceneColNames = sceneCols.map(col => col.Field);
    if (!sceneColNames.includes("scenario_json")) {
      await connection.execute(`ALTER TABLE players ADD COLUMN scenario_json JSON`);
      console.log("✅ Kolom 'scenario_json' ditambahkan ke tabel players.");
    }

    // 18. seamless meta + ringkasan progres di players
    const [playerCols2] = await connection.query("SHOW COLUMNS FROM players");
    const playerColNames2 = playerCols2.map(col => col.Field);
    const addPlayerCol = async (name, type) => {
      if (!playerColNames2.includes(name)) {
        await connection.query(`ALTER TABLE players ADD COLUMN ${name} ${type}`);
        console.log(`✅ Kolom '${name}' ditambahkan ke tabel players.`);
      }
    };
    await addPlayerCol("event_tag", "VARCHAR(255) NULL");
    await addPlayerCol("elearning_id", "VARCHAR(64) NULL");
    await addPlayerCol("elearning_type", "VARCHAR(64) NULL");
    await addPlayerCol("last_stage", "VARCHAR(255) NULL");
    await addPlayerCol("last_score", "INT NULL");

    if (!playerColNames2.includes("last_update")) {
      await connection.query(`
        ALTER TABLE players
        ADD COLUMN last_update TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      `);
      console.log("✅ Kolom 'last_update' ditambahkan ke tabel players.");
    } else {
      try {
        await connection.query(`
          ALTER TABLE players
          MODIFY COLUMN last_update TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        `);
      } catch (_) { }
    }

    // 19. Index untuk dashboard
    // Mengecek dan menambah index jika belum ada
    const [existingIndex] = await connection.query(`
          SHOW INDEX FROM players WHERE Key_name = 'idx_players_user_event'
        `);
    if (existingIndex.length === 0) {
      await connection.query(`
              ALTER TABLE players ADD INDEX idx_players_user_event (user_id, event_tag)
            `);
      console.log("✅ Index 'idx_players_user_event' ditambahkan.");
    } else {
      console.log("⚠️ Index 'idx_players_user_event' sudah ada.");
    }

    const [existingIndex2] = await connection.query(`
          SHOW INDEX FROM players WHERE Key_name = 'idx_players_last_update'
        `);
    if (existingIndex2.length === 0) {
      await connection.query(`
              ALTER TABLE players ADD INDEX idx_players_last_update (last_update)
            `);
      console.log("✅ Index 'idx_players_last_update' ditambahkan.");
    } else {
      console.log("⚠️ Index 'idx_players_last_update' sudah ada.");
    }

    console.log("✅ Inisialisasi database selesai.");
    process.exit(0);
  } catch (error) {
    console.error("❌ Gagal inisialisasi database:", error);
  } finally {
    connection.release();
  }
}

initializeDatabase();
