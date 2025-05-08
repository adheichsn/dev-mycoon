import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import bcrypt from "bcryptjs";

// ==========================
// GET /api/users - Admin only
// ==========================
export async function GET(req) {
    try {
        const session = await getServerSession(authOptions);

        if (!session || session.user.role !== "admin") {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
        }

        const [rows] = await db.query(`
            SELECT 
                users.id,
                users.name,
                users.email,
                users.role,
                users.username,
                users.location,
                users.job_position,
                users.trex,
                divisions.name AS division,
                witels.name AS witel
            FROM users
            LEFT JOIN divisions ON users.division_id = divisions.id
            LEFT JOIN witels ON users.witel_id = witels.id
        `);

        return NextResponse.json(rows);
    } catch (error) {
        console.error("GET /api/users error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

// ==========================
// POST /api/users - Admin only
// ==========================
export async function POST(req) {
    try {
        const session = await getServerSession(authOptions);

        if (!session || session.user.role !== "admin") {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
        }

        const {
            name,
            email,
            password,
            role = "user",
            username = null,
            location = null,
            job_position = null,
            division_id = null,
            witel_id = null,
            trex = null
        } = await req.json();

        if (!name || !email || !password) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        // Cek apakah email sudah digunakan
        const [[existing]] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
        if (existing) {
            return NextResponse.json({ error: "Email already exists" }, { status: 409 });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.query(`
            INSERT INTO users
                (name, email, password, role, username, location, job_position, division_id, witel_id, trex)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            name,
            email,
            hashedPassword,
            role,
            username,
            location,
            job_position,
            division_id,
            witel_id,
            trex
        ]);

        return NextResponse.json({ message: "User created successfully" }, { status: 201 });

    } catch (error) {
        console.error("POST /api/users error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
