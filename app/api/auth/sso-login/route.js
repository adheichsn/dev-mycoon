import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { db } from "@/lib/db";

export async function POST(req) {
    const body = await req.json();
    const { username, password } = body;

    // Encrypt password
    const secretKey = process.env.SSO_SECRET_KEY;
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', secretKey, iv);
    let encrypted = cipher.update(password, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    // Hit API eksternal SSO
    const apiBaseUrl = process.env.SSO_API_BASE_URL;
    const response = await fetch(`${apiBaseUrl}/v1/external/login-sso`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${process.env.EXTERNAL_API_TOKEN}`,
        },
        body: JSON.stringify({ username, password: encrypted }),
    });

    const data = await response.json();
    if (!response.ok) {
        return Response.json({ message: data.message || "SSO Login failed" }, { status: response.status });
    }

    // Data user dari eksternal
    const extUser = data.data;
    const email = extUser.email;
    const name = extUser.name;

    // --- Mapping gender ---
    let gender = extUser.gender || "";
    if (gender === "MALE") gender = "PRIA";
    else if (gender === "FEMALE") gender = "WANITA";
    else gender = "none";

    // Cek di DB lokal
    const [rows] = await db.query(
        "SELECT * FROM users WHERE email = ? LIMIT 1", [email]
    );

    let user;
    if (rows.length > 0) {
        user = rows[0];
        // Update gender jika berubah dari SSO (biar selalu sync)
        if (user.gender !== gender) {
            await db.query(`UPDATE users SET gender = ? WHERE id = ?`, [gender, user.id]);
            user.gender = gender;
        }
    } else {
        await db.query(
            `INSERT INTO users (name, email, password, role, is_sso, gender, nik) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [name, email, '', 'user', 1, gender, extUser.nik || null]
        );
        // Ambil user baru by email (lebih aman)
        const [newRows] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
        user = newRows[0];
    }

    // Unwrap MySQL RowDataPacket ke pure object
    user = JSON.parse(JSON.stringify(user));
    // console.log('DEBUG SSO user:', user);

    const userId = user.id || user.ID || user.Id;
    if (!userId) {
        return Response.json({ message: "User id not found. DB: " + JSON.stringify(user) }, { status: 500 });
    }

    const jwtToken = jwt.sign(
        {
            id: userId,
            email: user.email,
            name: user.name,
            role: user.role,
            gender: user.gender,
        },
        process.env.NEXTAUTH_SECRET,
        { expiresIn: "3d" }
    );

    // Return ke FE
    return Response.json({
        success: true,
        data: {
            ...user,
            id: userId,
            gender: user.gender,
            token: jwtToken,
        }
    });
}
