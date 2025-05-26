import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getToken } from "next-auth/jwt"; // Ganti ini
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export async function GET(req) {
    const authHeader = req.headers.get("authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return NextResponse.json({ error: "Missing token" }, { status: 401 });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(token, process.env.NEXTAUTH_SECRET);
        if (decoded.role !== "admin") {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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
                users.gender,
                users.trex,
                divisions.name AS division,
                witels.name AS witel
            FROM users
            LEFT JOIN divisions ON users.division_id = divisions.id
            LEFT JOIN witels ON users.witel_id = witels.id
        `);

        return NextResponse.json(rows);

    } catch (err) {
        console.error("JWT decode error:", err);
        return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }
}

export async function POST(req) {
    try {
        const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

        if (!token || token.role !== "admin") {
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
            trex = null,
            gender = "none"
        } = await req.json();

        if (!name || !email || !password) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const [[existing]] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
        if (existing) {
            return NextResponse.json({ error: "Email already exists" }, { status: 409 });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.query(`
            INSERT INTO users
                (name, email, password, role, username, location, job_position, division_id, witel_id, trex, gender)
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
            trex,
            gender
        ]);

        return NextResponse.json({ message: "User created successfully" }, { status: 201 });

    } catch (error) {
        console.error("POST /api/users error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
