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

    // Batch insert divisions and witels
    const divisionNames = divisionsData.map(d => `('${d.name}')`).join(',');
    await connection.query(`
      INSERT INTO divisions (name)
      VALUES ${divisionNames} ON DUPLICATE KEY UPDATE name = name
    `);

    const divisionIds = await connection.execute(`SELECT id, name FROM divisions`);
    const divisionMap = divisionIds.reduce((map, row) => {
      map[row.name] = row.id;
      return map;
    }, {});

    let witelsToInsert = [];
    for (const divisionName in witelsData) {
      const divisionId = divisionMap[divisionName];
      witelsToInsert.push(...witelsData[divisionName].map(witel => `('${witel}', ${divisionId})`));
    }

    if (witelsToInsert.length > 0) {
      await connection.query(`
        INSERT INTO witels (name, division_id)
        VALUES ${witelsToInsert.join(',')}
        ON DUPLICATE KEY UPDATE name = name
      `);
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
