import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";

export async function PUT(req) {
    try {
        // Ambil dan verifikasi token dari header
        const token = req.headers.get("authorization")?.split(" ")[1];
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const decoded = jwt.verify(token, process.env.NEXTAUTH_SECRET);
        const userId = decoded.id;

        // Ambil isi request body
        const { oldPass, newPass, confirmPass } = await req.json();

        if (!oldPass || !newPass || !confirmPass) {
            return NextResponse.json({ error: "Semua field wajib diisi." }, { status: 400 });
        }

        if (newPass !== confirmPass) {
            return NextResponse.json({ error: "Konfirmasi password tidak cocok." }, { status: 400 });
        }

        // Ambil user dari DB
        const [[user]] = await db.query("SELECT password FROM users WHERE id = ?", [userId]);
        if (!user) {
            return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
        }

        // Verifikasi password lama
        const match = await bcrypt.compare(oldPass, user.password);
        if (!match) {
            return NextResponse.json({ error: "Password lama salah." }, { status: 401 });
        }

        // Hash dan update password baru
        const hashed = await bcrypt.hash(newPass, 10);
        await db.query("UPDATE users SET password = ? WHERE id = ?", [hashed, userId]);

        return NextResponse.json({ message: "Password berhasil diubah." });
    } catch (err) {
        console.error("Error saat ubah password:", err);
        return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
    }
}
