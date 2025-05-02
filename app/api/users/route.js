import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdminFromToken } from "@/lib/auth-check";

// GET all users - Admin only
export async function GET(req) {
    try {
        const session = await requireAdminFromToken(req);
        if (!session) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
        }

        const [rows] = await db.query(
            "SELECT id, name, email, role, username, location, job_position FROM users"
        );
        return NextResponse.json(rows);
    } catch (error) {
        console.error("GET /api/users error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}


// POST create new user - Admin only
export async function POST(req) {
    try {
        const session = await requireAdminFromToken(req);
        if (!session) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
        }

        const { name, email, role } = await req.json();
        if (!name || !email || !role) {
            return NextResponse.json({ error: "Missing fields" }, { status: 400 });
        }

        const [result] = await db.query(
            "INSERT INTO users (name, email, role) VALUES (?, ?, ?)",
            [name, email, role]
        );

        return NextResponse.json({ message: "User created", id: result.insertId });
    } catch (error) {
        console.error("POST /api/users error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
