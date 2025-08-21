import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";

const JWT_SECRET = process.env.JWT_SECRET;

export async function POST(req) {
    try {
        const { email, password } = await req.json();

        // Validasi input
        if (!email || !password) {
            return new Response(
                JSON.stringify({ message: "Email and password are required" }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        // Cari user berdasarkan email
        const [users] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
        if (users.length === 0) {
            return new Response(
                JSON.stringify({ message: "Invalid credentials" }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        const user = users[0];

        // Verifikasi password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return new Response(
                JSON.stringify({ message: "Invalid credentials" }),
                { status: 401, headers: { "Content-Type": "application/json" } }
            );
        }

        // Buat JWT token
        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role,
            },
            JWT_SECRET,
            { expiresIn: "3d" }
        );

        // === Tambahan: set HttpOnly cookie supaya kebaca di middleware pada request berikutnya
        try {
            cookies().set("app-token", token, {
                httpOnly: true,
                sameSite: "lax",
                secure: process.env.NODE_ENV === "production",
                path: "/",
                maxAge: 60 * 60 * 24 * 3, // 3 hari
            });
        } catch (_) {
            // noop
        }

        // === Tambahan: dukung redirect langsung (default /simulation)
        const { searchParams } = new URL(req.url);
        const wantRedirect = searchParams.get("redirect") === "1";
        const callbackUrl = searchParams.get("callbackUrl");
        if (wantRedirect || callbackUrl) {
            const target =
                callbackUrl && callbackUrl.startsWith("/") ? callbackUrl : "/simulation";
            return NextResponse.redirect(new URL(target, req.url));
        }

        // Kirim response dengan token dan user info (behavior lama tetap ada)
        return new Response(
            JSON.stringify({
                message: "Login successful",
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    profile_picture: user.profile_picture || null,
                },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
        );
    } catch (error) {
        console.error("Login error:", error);
        return new Response(
            JSON.stringify({ message: "Internal server error" }),
            { status: 500, headers: { "Content-Type": "application/json" } }
        );
    }
}
