require("dotenv").config();
const bcrypt = require("bcrypt");
const { db } = require("../lib/db");

async function indexExists(conn, table, name) {
  const [rows] = await conn.query("SHOW INDEX FROM ?? WHERE Key_name = ?", [table, name]);
  return rows.length > 0;
}

async function initializeDatabase() {
  const connection = await db.getConnection();
  try {
    /* ---------- TABLES ---------- */
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS divisions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE
      )
    `);

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS witels (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        division_id INT NOT NULL,
        UNIQUE(name, division_id),
        FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE CASCADE
      )
    `);

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        role ENUM('user','admin') NOT NULL DEFAULT 'user',
        division_id INT,
        witel_id INT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        username VARCHAR(100),
        gender VARCHAR(20) DEFAULT 'none',
        location VARCHAR(100),
        nik VARCHAR(100),
        mydigilearn_user_id VARCHAR(64) NULL UNIQUE,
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

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS user_scores (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        event_tag VARCHAR(255),
        elearning_id VARCHAR(64) NOT NULL,
        elearning_type VARCHAR(64) NOT NULL DEFAULT '',
        score INT NOT NULL,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // pastikan elearning_type NOT NULL DEFAULT ''
    const [usCols] = await connection.query("SHOW COLUMNS FROM user_scores");
    const usCol = Object.fromEntries(usCols.map(c => [c.Field, c]));
    if (!usCol.elearning_type) {
      await connection.query(
        `ALTER TABLE user_scores ADD COLUMN elearning_type VARCHAR(64) NOT NULL DEFAULT '' AFTER elearning_id`
      );
    } else if (usCol.elearning_type.Null === "YES" || (usCol.elearning_type.Default ?? null) !== "") {
      await connection.query(`UPDATE user_scores SET elearning_type = '' WHERE elearning_type IS NULL`);
      await connection.query(
        `ALTER TABLE user_scores MODIFY COLUMN elearning_type VARCHAR(64) NOT NULL DEFAULT ''`
      );
    }

    // unique ringkasan skor
    const [usIdx] = await connection.query("SHOW INDEX FROM user_scores");
    const hasRightUnique = usIdx.some(i => i.Key_name === "uniq_user_evt_eid_etype" && i.Non_unique === 0);
    if (!hasRightUnique) {
      const uniques = [...new Set(
        usIdx.filter(i => i.Non_unique === 0 && i.Key_name !== "PRIMARY").map(i => i.Key_name)
      )];
      for (const k of uniques) {
        if (k === "user_id") continue;
        await connection.query(`ALTER TABLE user_scores DROP INDEX \`${k}\``);
      }
      await connection.query(`
        ALTER TABLE user_scores
        ADD UNIQUE KEY uniq_user_evt_eid_etype (user_id, event_tag, elearning_id, elearning_type)
      `);
    }

    /* ---------- seed divisions & witels ---------- */
    const divisionsData = [
      { name: "Divisi Telkom Regional 1" },
      { name: "Divisi Telkom Regional 2" },
      { name: "Divisi Telkom Regional 3" },
      { name: "Divisi Telkom Regional 4" },
      { name: "Divisi Telkom Regional 5" }
    ];
    const witelsData = {
      "Divisi Telkom Regional 1": [
        "WITEL ACEH", "WITEL SUMUT", "WITEL RIAU", "WITEL SUMBAR JAMBI", "WITEL SUMBAGSEL", "WITEL LAMPUNG BENGKULU"
      ],
      "Divisi Telkom Regional 2": [
        "WITEL BANTEN", "WITEL JAKARTA INNER", "WITEL JAKARTA CENTRUM", "WITEL JAKARTA OUTER",
        "WITEL PRIANGAN BARAT", "WITEL BEKASI KARAWANGAN", "WITEL BANDUNG", "WITEL PRIANGAN TIMUR"
      ],
      "Divisi Telkom Regional 3": [
        "WITEL SURAMADU", "WITEL JATIM TIMUR", "WITEL JATIM BARAT", "WITEL BALI",
        "WITEL NUSA TENGGARA", "WITEL SEMARANG JATENG UTARA", "WITEL YOGYA JATENG SELATAN", "WITEL SOLO JATENG TIMUR"
      ],
      "Divisi Telkom Regional 4": ["WITEL BALIKPAPAN", "WITEL KALBAR", "WITEL KALSELTENG", "WITEL KALTIMTARA"],
      "Divisi Telkom Regional 5": ["WITEL SULBAGSEL", "WITEL SULBAGTENG", "WITEL SUMALUT", "WITEL PAPUA", "WITEL PAPUA BARAT"]
    };

    for (const division of divisionsData) {
      await connection.execute(
        `INSERT INTO divisions (name) VALUES (?) ON DUPLICATE KEY UPDATE name = name`, [division.name]
      );
      const [divisionRows] = await connection.execute(
        `SELECT id FROM divisions WHERE name = ?`, [division.name]
      );
      const divisionId = divisionRows[0].id;
      for (const witel of witelsData[division.name]) {
        const [existing] = await connection.execute(
          `SELECT 1 FROM witels WHERE name = ? AND division_id = ?`,
          [witel, divisionId]
        );
        if (existing.length === 0) {
          await connection.execute(
            `INSERT INTO witels (name, division_id) VALUES (?, ?)`,
            [witel, divisionId]
          );
        }
      }
    }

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

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS badges (
        id INT AUTO_INCREMENT PRIMARY KEY,
        label VARCHAR(255) NOT NULL,
        description TEXT,
        image_url VARCHAR(255)
      )
    `);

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

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS players (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        mdl_user_id VARCHAR(64) NULL,
        event_tag VARCHAR(255) NULL,
        elearning_id VARCHAR(64) NULL,
        elearning_type VARCHAR(64) NULL,
        attempt_no INT NOT NULL DEFAULT 1,
        status ENUM('in_progress','completed') NOT NULL DEFAULT 'in_progress',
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
        INDEX idx_players_last_update (last_update),
        INDEX idx_players_mdl_uid (mdl_user_id)
      )
    `);

    // === Normalisasi kolom players agar index equality kepakai
    const [pCols] = await connection.query("SHOW COLUMNS FROM players");
    const pCol = Object.fromEntries(pCols.map(c => [c.Field, c]));

    if (pCol.elearning_id && pCol.elearning_id.Null === "YES") {
      await connection.query(`UPDATE players SET elearning_id = '' WHERE elearning_id IS NULL`);
      await connection.query(`ALTER TABLE players MODIFY elearning_id VARCHAR(64) NOT NULL DEFAULT ''`);
    }
    if (pCol.elearning_type && pCol.elearning_type.Null === "YES") {
      await connection.query(`UPDATE players SET elearning_type = '' WHERE elearning_type IS NULL`);
      await connection.query(`ALTER TABLE players MODIFY elearning_type VARCHAR(64) NOT NULL DEFAULT ''`);
    }

    if (!pCol.mdl_user_id) {
      await connection.query(`ALTER TABLE players ADD COLUMN mdl_user_id VARCHAR(64) NULL AFTER user_id`);
      await connection.query(`CREATE INDEX idx_players_mdl_uid ON players (mdl_user_id)`);
    }
    if (!pCol.attempt_no) {
      await connection.query(`ALTER TABLE players ADD COLUMN attempt_no INT NOT NULL DEFAULT 1 AFTER elearning_type`);
    }
    if (!pCol.status) {
      await connection.query(`ALTER TABLE players ADD COLUMN status ENUM('in_progress','completed') NOT NULL DEFAULT 'in_progress' AFTER attempt_no`);
    }

    await connection.query(`UPDATE players SET attempt_no = 1 WHERE attempt_no IS NULL`);
    try {
      await connection.query(`
        UPDATE players p
        JOIN (
          SELECT id,
            ROW_NUMBER() OVER (
              PARTITION BY user_id, COALESCE(mdl_user_id,''), COALESCE(event_tag,''), COALESCE(elearning_id,''), COALESCE(elearning_type,'')
              ORDER BY created_at ASC, id ASC
            ) AS rn
          FROM players
        ) x ON x.id = p.id
        SET p.attempt_no = x.rn
      `);
    } catch { /* MySQL 5.7 tidak support window function, aman di-skip */ }

    // Unique session
    const [pIdx] = await connection.query("SHOW INDEX FROM players");
    const hasUQ = pIdx.some(i => i.Key_name === "uq_players_session" && i.Non_unique === 0);
    if (!hasUQ) {
      await connection.query(`
        ALTER TABLE players
        ADD UNIQUE KEY uq_players_session (user_id, mdl_user_id, event_tag, elearning_id, elearning_type, attempt_no)
      `);
    }

    /* ---------- INDEX anti-FILESORT ---------- */
    if (!(await indexExists(connection, "players", "idx_players_user_id_id"))) {
      await connection.query(`CREATE INDEX idx_players_user_id_id ON players (user_id, id)`);
    }
    if (!(await indexExists(connection, "players", "idx_players_user_filters_id"))) {
      await connection.query(`
        CREATE INDEX idx_players_user_filters_id
        ON players (user_id, event_tag, elearning_id, elearning_type, id)
      `);
    }
    if (!(await indexExists(connection, "user_scores", "idx_us_user_id_id"))) {
      await connection.query(`CREATE INDEX idx_us_user_id_id ON user_scores (user_id, id)`);
    }
    if (!(await indexExists(connection, "user_scores", "idx_us_user_filters_id"))) {
      await connection.query(`
        CREATE INDEX idx_us_user_filters_id
        ON user_scores (user_id, event_tag, elearning_id, elearning_type, id)
      `);
    }

    /* ---------- player_journals + scenes/dll ---------- */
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

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS dialogues (
        id INT AUTO_INCREMENT PRIMARY KEY,
        scene_id INT NOT NULL,
        speaker_name VARCHAR(50),
        narration_text TEXT,
        FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE
      )
    `);

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS decisions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        scene_id INT NOT NULL,
        question TEXT,
        FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE
      )
    `);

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

    // seed badges
    const [badgeRows] = await connection.query("SELECT COUNT(*) AS count FROM badges");
    if (badgeRows[0].count === 0) {
      await connection.query(`
        INSERT INTO badges (label, description, image_url)
        VALUES 
          ('Consultative Master', 'Kamu sudah berada di level tertinggi!', 'https://iili.io/3bjhR72.md.png'),
          ('Strategic Challenger', 'Kamu selalu gesit dan penuh inisiatif.', 'https://iili.io/3bjhAdl.png'),
          ('Engaged Collaborator', 'Kamu menunjukkan komitmen yang kuat untuk terus bertumbuh.', 'https://iili.io/3bjhTg4.png'),
          ('Learning Advocate', 'Kamu sedang membangun fondasi yang baik.', 'https://iili.io/3bjhI1f.png')
      `);
    }

    // seed admin
    const [adminRows] = await connection.execute(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
    if (adminRows.length === 0) {
      const hashedPassword = await bcrypt.hash("admin123", 10);
      await connection.execute(
        `INSERT INTO users (name, email, password, role)
          VALUES ('Admin', 'admin@example.com', ?, 'admin')`,
        [hashedPassword]
      );
    }

    console.log("✅ Inisialisasi database selesai.");
    process.exit(0);
  } catch (error) {
    console.error("❌ Gagal inisialisasi database:", error);
    process.exit(1);
  } finally {
    connection.release();
  }
}

initializeDatabase();
