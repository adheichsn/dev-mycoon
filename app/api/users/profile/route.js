import { db } from "@/lib/db";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.NEXTAUTH_SECRET;

function extractToken(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.split(" ")[1];
    return token;
}

async function getUserFromToken(req) {
    const token = extractToken(req);
    if (!token) return null;

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        return decoded;
    } catch (err) {
        return null;
    }
}

export async function GET(req) {
    const user = await getUserFromToken(req);
    if (!user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
    }

    try {
        const [rows] = await db.query(`
            SELECT name, username, location, job_position, trex
            FROM users
            WHERE id = ?
        `, [user.id]);

        if (rows.length === 0) {
            return new Response(JSON.stringify({ error: "User not found" }), { status: 404 });
        }

        return Response.json(rows[0]);
    } catch (error) {
        console.error("GET profile error:", error);
        return new Response(JSON.stringify({ error: "Internal Server Error" }), { status: 500 });
    }
}

export async function POST(req) {
    const user = await getUserFromToken(req);
    if (!user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
    }

    try {
        const body = await req.json();
        const { name, username, location, job_position, trex } = body;

        if (!name || !username) {
            return new Response(JSON.stringify({ error: "Name and username are required" }), { status: 400 });
        }

        const [result] = await db.query(`
            UPDATE users 
            SET name = ?, username = ?, location = ?, job_position = ?, trex = ?
            WHERE id = ?
        `, [name.trim(), username.trim(), location || null, job_position || null, trex || null, user.id]);

        if (result.affectedRows === 0) {
            return new Response(JSON.stringify({ error: "User not found" }), { status: 404 });
        }

        return new Response(JSON.stringify({ message: "Profile updated" }), { status: 200 });
    } catch (error) {
        console.error("POST profile error:", error);
        return new Response(JSON.stringify({ error: "Internal Server Error" }), { status: 500 });
    }
}
