import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

export async function GET(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        if (token.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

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
    } catch (e) {
        console.error("GET /api/users error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        if (token.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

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
            gender = "none",
        } = await req.json();

        if (!name || !email || !password) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const [[existing]] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
        if (existing) {
            return NextResponse.json({ error: "Email already exists" }, { status: 409 });
        }

        const bcrypt = (await import("bcryptjs")).default;
        const hashedPassword = await bcrypt.hash(password, 10);

        await db.query(
            `
      INSERT INTO users
        (name, email, password, role, username, location, job_position, division_id, witel_id, trex, gender)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
            [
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
                gender,
            ]
        );

        return NextResponse.json({ message: "User created successfully" }, { status: 201 });
    } catch (e) {
        console.error("POST /api/users error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
