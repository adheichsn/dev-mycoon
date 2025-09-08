// /app/api/auth/login/route.js
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const trimOrNull = (v) => {
    if (v == null) return null;
    const s = String(v).trim();
    return s.length ? s : null;
};
const looksLikeEmail = (s) => /\S+@\S+\.\S+/.test(String(s || ""));

export async function POST(req) {
    try {
        const body = await req.json();
        const username = trimOrNull(body?.username ?? body?.email);
        const password = trimOrNull(body?.password);

        if (!username || !password) {
            return new Response(JSON.stringify({ message: "Email/NIK dan password wajib diisi" }),
                { status: 400, headers: { "Content-Type": "application/json" } });
        }

        const emailParam = looksLikeEmail(username) ? username : null;
        const nikParam = !looksLikeEmail(username) ? username : null;

        const [rows] = await db.query(
            `SELECT * FROM users 
       WHERE (email = ? AND ? IS NOT NULL) OR (nik = ? AND ? IS NOT NULL)
       LIMIT 1`,
            [emailParam, emailParam, nikParam, nikParam]
        );

        if (!rows.length) {
            return new Response(JSON.stringify({ message: "Invalid credentials" }),
                { status: 401, headers: { "Content-Type": "application/json" } });
        }

        const user = rows[0];

        // akun SSO tidak boleh lewat lokal
        if (user.is_sso) {
            return new Response(JSON.stringify({ message: "Akun SSO. Silakan login via SSO." }),
                { status: 403, headers: { "Content-Type": "application/json" } });
        }

        const ok = await bcrypt.compare(password, user.password || "");
        if (!ok) {
            return new Response(JSON.stringify({ message: "Invalid credentials" }),
                { status: 401, headers: { "Content-Type": "application/json" } });
        }

        const jwtSecret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;
        if (!jwtSecret) {
            return new Response(JSON.stringify({ message: "JWT secret belum dikonfigurasi" }),
                { status: 500, headers: { "Content-Type": "application/json" } });
        }

        const token = jwt.sign(
            { id: user.id, email: user.email || null, role: user.role || "user" },
            jwtSecret,
            { expiresIn: "3d" }
        );

        return new Response(JSON.stringify({
            success: true,
            data: {
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email || null,
                    role: user.role || "user",
                    nik: user.nik || null,
                    profile_picture: user.profile_picture || null,
                }
            }
        }), { status: 200, headers: { "Content-Type": "application/json" } });
    } catch (error) {
        console.error("Local login error:", { message: error?.message, code: error?.code, sql: error?.sqlMessage });
        return new Response(JSON.stringify({ message: "Internal server error" }),
            { status: 500, headers: { "Content-Type": "application/json" } });
    }
}
