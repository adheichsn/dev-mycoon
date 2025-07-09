import { db } from "@/lib/db";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

async function getUserFromToken(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;

    const token = authHeader.split(" ")[1];
    try {
        return jwt.verify(token, JWT_SECRET);
    } catch {
        return null;
    }
}

export async function POST(req) {
    const user = await getUserFromToken(req);
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });

    const { message, rating } = await req.json();
    if (!message || !rating)
        return new Response(JSON.stringify({ error: "Invalid input" }), { status: 400 });

    const [result] = await db.query(
        `INSERT INTO feedback (user_id, rating, message) VALUES (?, ?, ?)`,
        [user.id, rating, message]
    );

    return Response.json({ success: true, id: result.insertId });
}

export async function GET(req) {
    const user = await getUserFromToken(req);
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });

    const [rows] = await db.query("SELECT role FROM users WHERE id = ?", [user.id]);
    if (!rows.length || rows[0].role !== "admin")
        return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });

    const [feedback] = await db.query(`
        SELECT f.id, f.rating, f.message, f.created_at, u.name, u.email
        FROM feedback f
        JOIN users u ON f.user_id = u.id
        ORDER BY f.created_at DESC
    `);

    return Response.json({ feedback });
}

export async function DELETE(req) {
    const user = await getUserFromToken(req);
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });

    const [rows] = await db.query("SELECT role FROM users WHERE id = ?", [user.id]);
    if (!rows.length || rows[0].role !== "admin")
        return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });

    const { ids } = await req.json();
    if (!Array.isArray(ids) || ids.length === 0)
        return new Response(JSON.stringify({ error: "Missing feedback IDs" }), { status: 400 });

    await db.query(
        `DELETE FROM feedback WHERE id IN (${ids.map(() => "?").join(",")})`,
        ids
    );

    return Response.json({ success: true });
}
