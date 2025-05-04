import { db } from "@/lib/db";
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";

const JWT_SECRET = process.env.NEXTAUTH_SECRET;

// 🔐 Ambil token dari Authorization header
function extractToken(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) return null;
    return authHeader.split(" ")[1];
}

// 🔐 Decode token & validasi user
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

// ✅ GET: Ambil data profil user
export async function GET(req) {
    const user = await getUserFromToken(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const [rows] = await db.query(`
            SELECT name, email, username, location, job_position, trex
            FROM users
            WHERE id = ?
        `, [user.id]);


        if (!rows.length) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        return NextResponse.json(rows[0]);
    } catch (error) {
        console.error("GET /profile error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

// ✅ POST: Update data profil user
export async function POST(req) {
    const user = await getUserFromToken(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { name, username, location, job_position, trex } = body;

        if (!name?.trim() || !username?.trim()) {
            return NextResponse.json({ error: "Name and username are required" }, { status: 400 });
        }

        const [result] = await db.query(`
            UPDATE users
            SET name = ?, username = ?, location = ?, job_position = ?, trex = ?
            WHERE id = ?
        `, [
            name.trim(),
            username.trim(),
            location?.trim() || null,
            job_position?.trim() || null,
            trex?.trim() || null,
            user.id
        ]);

        if (result.affectedRows === 0) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        return NextResponse.json({ message: "Profile updated" });
    } catch (error) {
        console.error("POST /profile error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
