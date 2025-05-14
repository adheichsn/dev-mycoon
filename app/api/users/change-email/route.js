import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";

const JWT_SECRET = process.env.NEXTAUTH_SECRET;

function extractToken(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) return null;
    return authHeader.split(" ")[1];
}

async function getUserFromToken(req) {
    try {
        const token = extractToken(req);
        if (!token) return null;
        const decoded = jwt.verify(token, JWT_SECRET);
        return decoded;
    } catch (err) {
        console.error("Token error:", err.message);
        return null;
    }
}

export async function PUT(req) {
    const user = await getUserFromToken(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const { newEmail, password } = await req.json();

        if (!newEmail || !password) {
            return NextResponse.json({ error: "Email dan password harus diisi." }, { status: 400 });
        }

        // 1. Check if email already exists
        const [[existing]] = await db.query("SELECT id FROM users WHERE email = ?", [newEmail]);
        if (existing) {
            return NextResponse.json({ error: "Email sudah digunakan." }, { status: 409 });
        }

        // 2. Get current user data
        const [[userRow]] = await db.query("SELECT password FROM users WHERE id = ?", [user.id]);
        if (!userRow) {
            return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
        }

        // 3. Check password
        const isMatch = await bcrypt.compare(password, userRow.password);
        if (!isMatch) {
            return NextResponse.json({ error: "Password salah." }, { status: 403 });
        }

        // 4. Update email
        await db.query("UPDATE users SET email = ? WHERE id = ?", [newEmail, user.id]);

        return NextResponse.json({ message: "Email berhasil diperbarui." });
    } catch (err) {
        console.error("Error ubah email:", err);
        return NextResponse.json({ error: "Gagal mengubah email." }, { status: 500 });
    }
}
