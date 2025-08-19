require("dotenv").config();
const bcrypt = require("bcrypt");
const { db } = require("../lib/db");

async function initializeDatabase() {
    const connection = await db.getConnection();
    try {
        // 1. Create 'divisions' table
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS divisions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL UNIQUE
            )
        `);

        // 2. Create 'witels' table with UNIQUE(name, division_id)
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS witels (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                division_id INT NOT NULL,
                UNIQUE(name, division_id),
                FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE CASCADE
            )
        `);

        // 3. Create 'users' table
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                email VARCHAR(255) NOT NULL UNIQUE,
                password VARCHAR(255) NOT NULL,
                role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
                division_id INT,
                witel_id INT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                elearning_id INT DEFAULT NULL,
                elearning_type VARCHAR(255) DEFAULT NULL,
                event_tag VARCHAR(255) DEFAULT NULL,
                FOREIGN KEY (division_id) REFERENCES divisions(id) ON DELETE SET NULL,
                FOREIGN KEY (witel_id) REFERENCES witels(id) ON DELETE SET NULL
            )
        `);

        // 4. Seed initial divisions and witels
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
                INSERT INTO divisions (name)
                VALUES (?) ON DUPLICATE KEY UPDATE name=name
            `, [division.name]);

            const [[divisionRow]] = await connection.execute(`
                SELECT id FROM divisions WHERE name = ?
            `, [division.name]);

            for (const witel of witelsData[division.name]) {
                const [existing] = await connection.execute(`
                    SELECT 1 FROM witels WHERE name = ? AND division_id = ?
                `, [witel, divisionRow.id]);

                if (existing.length === 0) {
                    await connection.execute(`
                        INSERT INTO witels (name, division_id)
                        VALUES (?, ?)
                    `, [witel, divisionRow.id]);
                }
            }
        }

        // 5. Add optional columns to users table if not exist
        const [columns] = await connection.query("SHOW COLUMNS FROM users");
        const columnNames = columns.map(col => col.Field);

        const addColumn = async (name, type) => {
            if (!columnNames.includes(name)) {
                await connection.query(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
                console.log(`✅ Kolom '${name}' ditambahkan ke tabel users.`);
            }
        };

        await connection.execute(`
            CREATE TABLE IF NOT EXISTS elearning_events (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                user_id INT NOT NULL,
                event_tag VARCHAR(255) NULL,
                elearning_id VARCHAR(100) NULL,
                elearning_type VARCHAR(100) NULL,
                source VARCHAR(50) DEFAULT 'sso',
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                KEY idx_user_created (user_id, created_at),
                KEY idx_tag (event_tag),
                KEY idx_elearn (elearning_id, elearning_type),
                CONSTRAINT fk_events_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
                ALTER TABLE elearning_events
                ADD COLUMN score DECIMAL(10,2) NULL AFTER event_tag;

                CREATE INDEX idx_stage_score ON elearning_events (event_tag, user_id, elearning_id, id);
        `);

        // // 2) Tambah kolom score kalau belum ada
        // const [colsEv2] = await connection.query("SHOW COLUMNS FROM elearning_events");
        // if (!colsEv2.some(c => c.Field === "score")) {
        //     await connection.execute(`
        //         ALTER TABLE elearning_events
        //         ADD COLUMN score DECIMAL(10,2) NULL AFTER event_tag
        //     `);
        //     console.log("✅ Kolom 'score' ditambahkan ke elearning_events.");
        // }

        // // 3) Tambah index yang relevan kalau belum ada
        // // (a) index untuk query "latest per (user, course)"
        // const [idx1] = await connection.query(`
        //     SHOW INDEX FROM elearning_events WHERE Key_name = 'idx_user_course_id'
        // `);
        // if (!idx1.length) {
        //     await connection.execute(`
        //         CREATE INDEX idx_user_course_id
        //         ON elearning_events (user_id, elearning_id, id)
        //     `);
        // }

        // // (b) index untuk stage-specific latest (pretest/materi/posttest)
        // const [idx2] = await connection.query(`
        //     SHOW INDEX FROM elearning_events WHERE Key_name = 'idx_user_course_tag_id'
        // `);
        // if (!idx2.length) {
        //     await connection.execute(`
        //         CREATE INDEX idx_user_course_tag_id
        //         ON elearning_events (user_id, elearning_id, event_tag, id)
        //     `);
        // }

        // Tambahkan kolom external_role bila belum ada
        const [colsEv] = await connection.query("SHOW COLUMNS FROM elearning_events");
        if (!colsEv.some(c => c.Field === "external_role")) {
            await connection.execute("ALTER TABLE elearning_events ADD COLUMN external_role VARCHAR(100) NULL AFTER elearning_type");
            await connection.execute("CREATE INDEX idx_external_role ON elearning_events(external_role)");
            console.log("✅ Kolom 'external_role' ditambahkan ke elearning_events.");
        }

        // Migrasi data dari users ke elearning_events (jika ada)
        const [columns2] = await connection.query("SHOW COLUMNS FROM users");
        const colSet = new Set(columns2.map(c => c.Field));
        const hasAnyElearningCols = ["elearning_id", "elearning_type", "event_tag"].some(c => colSet.has(c));

        if (hasAnyElearningCols) {
            const [[cntEv]] = await connection.query("SELECT COUNT(*) AS c FROM elearning_events");
            if (cntEv.c === 0) {
                await connection.execute(`
                    INSERT INTO elearning_events (user_id, event_tag, elearning_id, elearning_type, source, created_at)
                    SELECT id, event_tag, CAST(elearning_id AS CHAR), elearning_type, 'migrated-from-users', created_at
                    FROM users
                    WHERE event_tag IS NOT NULL OR elearning_id IS NOT NULL OR elearning_type IS NOT NULL
                `);
                console.log("✅ Migrated users.elearning_* → elearning_events");
            }
            const dropIfExists = async (name) => {
                if (colSet.has(name)) {
                    await connection.query(`ALTER TABLE users DROP COLUMN ${name}`);
                    console.log(`🧹 Dropped column '${name}' from users.`);
                }
            };
            await dropIfExists("elearning_id");
            await dropIfExists("elearning_type");
            await dropIfExists("event_tag");
        }

        // Buat/Update view user_latest_elearning
        await connection.execute(`
            CREATE OR REPLACE VIEW user_latest_elearning AS
            SELECT e1.*
            FROM elearning_events e1
            JOIN (
                SELECT user_id, MAX(id) AS max_id
                FROM elearning_events
                GROUP BY user_id
            ) mx ON mx.user_id = e1.user_id AND mx.max_id = e1.id
        `);
        console.log("✅ View 'user_latest_elearning' dibuat/diupdate.");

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

        // 9. default admin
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
        const [[badgeCount]] = await connection.query("SELECT COUNT(*) as count FROM badges");
        if (badgeCount.count === 0) {
            await connection.query(`
                INSERT INTO badges (label, description, image_url) VALUES 
                ('Consultative Master', 'Kamu sudah berada di level tertinggi!', 'https://iili.io/3bjhR72.md.png'),
                ('Strategic Challenger', 'Kamu selalu gesit dan penuh inisiatif.', 'https://iili.io/3bjhAdl.png'),
                ('Engaged Collaborator', 'Kamu menunjukkan komitmen yang kuat.', 'https://iili.io/3bjhTg4.png'),
                ('Learning Advocate', 'Kamu sedang membangun fondasi yang baik.', 'https://iili.io/3bjhI1f.png')
            `);
            console.log("✅ Data awal badges ditambahkan.");
        }

        // 11-17. players, journals, scenes, dialogues, decisions, decision_options
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS players (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                game_stage_progress VARCHAR(50),
                target_company_selected VARCHAR(255),
                ivca_company_result TEXT,
                prospecting_and_profiling_score INT DEFAULT 0,
                rapport_score INT DEFAULT 0,
                probing_score INT DEFAULT 0,
                solution_score INT DEFAULT 0,
                objection_and_closing_score INT DEFAULT 0,
                total_score INT DEFAULT 0,
                start_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        `);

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

        const [sceneCols] = await connection.query("SHOW COLUMNS FROM players");
        if (!sceneCols.some(col => col.Field === "scenario_json")) {
            await connection.execute(`ALTER TABLE players ADD COLUMN scenario_json JSON`);
            console.log("✅ Kolom 'scenario_json' ditambahkan ke tabel players.");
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
