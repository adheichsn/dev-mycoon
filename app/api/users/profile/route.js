import { db } from "@/lib/db";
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

// ✅ GET: Ambil profil user + nama divisi & witel
export async function GET(req) {
    const user = await getUserFromToken(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const [rows] = await db.query(`
            SELECT 
                u.id, u.name, u.email, u.username, u.location, u.job_position, u.trex,
                u.gender,
                u.profile_picture,
                u.division_id, d.name AS division_name,
                u.witel_id, w.name AS witel_name
            FROM users u
            LEFT JOIN divisions d ON u.division_id = d.id
            LEFT JOIN witels w ON u.witel_id = w.id
            WHERE u.id = ?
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

// ✅ POST: Update profil user secara aman (hanya field valid & dikirim)
export async function POST(req) {
    const user = await getUserFromToken(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        // ⛔ Cek apakah content-type adalah JSON
        const contentType = req.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
            return NextResponse.json({ error: "Invalid content type" }, { status: 400 });
        }

        // ✅ Coba parse JSON
        let body;
        try {
            body = await req.json();
        } catch (jsonError) {
            return NextResponse.json({ error: "Invalid JSON format" }, { status: 400 });
        }

        // ⛔ Validasi minimal input
        if (!body.name?.trim() || !body.username?.trim()) {
            return NextResponse.json({ error: "Name and username are required" }, { status: 400 });
        }

        const allowedFields = [
            "name", "username", "gender", "location", "job_position", "trex", "division_id", "witel_id"
        ];

        const updates = [];
        const values = [];

        for (const field of allowedFields) {
            const value = body[field];

            if (
                value !== undefined &&
                !(["division_id", "witel_id"].includes(field) && value === "")
            ) {
                updates.push(`${field} = ?`);
                values.push(value?.trim?.() ?? value);
            }
        }

        if (updates.length === 0) {
            return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
        }

        values.push(user.id);

        const [result] = await db.query(
            `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
            values
        );

        if (result.affectedRows === 0) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        return NextResponse.json({ message: "Profile updated successfully" });
    } catch (error) {
        console.error("POST /profile error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}