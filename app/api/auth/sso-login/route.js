import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { db } from "@/lib/db";

export async function POST(req) {
    try {
        const body = await req.json();
        console.log("Request body received in SSO API:", body);
        const { username, password } = body;

        // 🔐 Enkripsi password untuk SSO API eksternal
        if (!password) {
            return Response.json({ message: "Password is required" }, { status: 400 });
        }

        const secretKey = process.env.SSO_SECRET_KEY;
        const iv = Buffer.alloc(16, 0);
        const cipher = crypto.createCipheriv('aes-256-cbc', secretKey, iv);
        let encrypted = cipher.update(password, 'utf8', 'hex');
        encrypted += cipher.final('hex');

        // 🌐 Request ke API eksternal
        const apiBaseUrl = process.env.SSO_API_BASE_URL;
        const response = await fetch(`${apiBaseUrl}/v1/external/login-sso`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${process.env.EXTERNAL_API_TOKEN}`,
            },
            body: JSON.stringify({ username, password: encrypted }),  // Kirimkan password terenkripsi
        });

        const data = await response.json();

        if (!response.ok) {
            return Response.json({ message: data.message || "SSO Login failed" }, { status: response.status });
        }

        const extUser = data.data;
        const email = extUser.email;
        const name = extUser.name;
        const nik = extUser.nik || null;

        // 👤 Gender Mapping
        let gender = extUser.gender || "";
        gender = gender === "MALE" ? "PRIA" : gender === "FEMALE" ? "WANITA" : "none";

        // 📦 Sinkronisasi user ke DB lokal
        const [rows] = await db.query("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);

        let user;
        if (rows.length > 0) {
            user = rows[0];

            // 🔄 Sync gender jika berubah
            if (user.gender !== gender) {
                await db.query("UPDATE users SET gender = ? WHERE id = ?", [gender, user.id]);
                user.gender = gender;
            }
        } else {
            await db.query(
                `INSERT INTO users (name, email, password, role, is_sso, gender, nik) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [name, email, '', 'user', 1, gender, nik]
            );
            const [newRows] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
            user = newRows[0];
        }

        // ✅ Unwrap MySQL RowDataPacket
        user = JSON.parse(JSON.stringify(user));
        const userId = user.id;

        if (!userId) {
            return Response.json({ message: "User ID not found after SSO login" }, { status: 500 });
        }

        // 🔐 Generate JWT token untuk NextAuth
        const jwtToken = jwt.sign(
            {
                id: userId,
                email: user.email,
                name: user.name,
                role: user.role,
            },
            process.env.NEXTAUTH_SECRET,
            { expiresIn: "3d" }
        );

        // ✅ Kembalikan response ke frontend
        return Response.json({
            success: true,
            data: {
                id: userId,
                email: user.email,
                name: user.name,
                role: user.role,
                nik: user.nik,
                gender: user.gender,
                token: jwtToken,
            },
        });
    } catch (err) {
        console.error("SSO login error:", err);
        return Response.json({ message: "Internal Server Error during SSO" }, { status: 500 });
    }
}
