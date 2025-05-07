import mysql from "mysql2/promise";
import bcrypt from "bcrypt";

// Database Pool
export const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
});

async function initializeDatabase() {
    const connection = await db.getConnection();
    try {
        // 1. Buat tabel users
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                email VARCHAR(255) NOT NULL UNIQUE,
                password VARCHAR(255) NOT NULL,
                role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // 2. Tambah kolom opsional ke tabel users jika belum ada
        const [columns] = await connection.query("SHOW COLUMNS FROM users");
        const columnNames = columns.map(col => col.Field);

        const addColumn = async (name, type) => {
            if (!columnNames.includes(name)) {
                await connection.query(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
                console.log(`✅ Kolom '${name}' ditambahkan ke tabel users.`);
            }
        };

        await addColumn("username", "VARCHAR(100)");
        await addColumn("location", "VARCHAR(100)");
        await addColumn("job_position", "VARCHAR(100)");
        await addColumn("trex", "TEXT");
        await addColumn("reset_token", "VARCHAR(255)");
        await addColumn("reset_token_expiry", "DATETIME");

        // 3. Buat tabel feedback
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

        // 4. Buat tabel badges
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS badges (
                id INT AUTO_INCREMENT PRIMARY KEY,
                label VARCHAR(255) NOT NULL,
                description TEXT,
                image_url VARCHAR(255)
            )
        `);

        // 5. Buat tabel user_badges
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

        // 6. Tambah admin default jika belum ada
        const [adminRows] = await connection.execute(
            `SELECT id FROM users WHERE role = 'admin' LIMIT 1`
        );

        if (adminRows.length === 0) {
            const hashedPassword = await bcrypt.hash("admin123", 10);
            await connection.execute(`
                INSERT INTO users (name, email, password, role)
                VALUES ('Admin', 'admin@example.com', ?, 'admin')
            `, [hashedPassword]);
            console.log("✅ Akun admin default berhasil dibuat.");
        }

        // 7. Tambah data awal ke tabel badges jika kosong
        const [badgeRows] = await connection.query("SELECT COUNT(*) as count FROM badges");
        if (badgeRows[0].count === 0) {
            await connection.query(`
                INSERT INTO badges (label, description, image_url)
                VALUES 
                    ('Early Bird', 'Login pertama kali', 'https://cdn.fastly.steamstatic.com/steamcommunity/public/images/apps/2531310/e7bf84c9a869b7507351488b71d2a5dfd72e639a.jpg'),
                    ('Achiever', 'Menyelesaikan semua tugas', 'https://cdn.fastly.steamstatic.com/steamcommunity/public/images/apps/2531310/8cb143db25366ab6983efc4477b148df6270cbce.jpg'),
                    ('Helper', 'Memberi feedback', 'https://cdn.fastly.steamstatic.com/steamcommunity/public/images/apps/2531310/62b6b4a81b1c7188fc15d168f0d1f18e309a599a.jpg')
            `);
            console.log("✅ Data awal badges ditambahkan.");
        }

        console.log("✅ Inisialisasi database selesai.");
    } catch (error) {
        console.error("❌ Gagal inisialisasi database:", error);
    } finally {
        connection.release();
    }
}

// Jalankan otomatis saat file diimport
initializeDatabase();
