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
    try {
        const user = await getUserFromToken(req);
        if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
        });

        const { message, rating } = await req.json();
        if (!message || !rating) {
            return new Response(JSON.stringify({ error: "Invalid input" }), {
                status: 400,
                headers: { "Content-Type": "application/json" },
            });
        }

        const [result] = await db.query(
            `INSERT INTO feedback (user_id, rating, message) VALUES (?, ?, ?)`,
            [user.id, rating, message]
        );

        return Response.json({ success: true, id: result.insertId });
    } catch (error) {
        return new Response(JSON.stringify({ error: "Internal server error" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    }
}

export async function GET(req) {
    try {
        const user = await getUserFromToken(req);
        if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
        });

        const [rows] = await db.query("SELECT role FROM users WHERE id = ?", [user.id]);
        if (!rows.length || rows[0].role !== "admin") {
            return new Response(JSON.stringify({ error: "Forbidden" }), {
                status: 403,
                headers: { "Content-Type": "application/json" },
            });
        }

        const [feedback] = await db.query(`
        SELECT f.id, f.rating, f.message, f.created_at, u.name, u.email
        FROM feedback f
        JOIN users u ON f.user_id = u.id
        ORDER BY f.created_at DESC
    `);

        return Response.json({ feedback });
    } catch (error) {
        return new Response(JSON.stringify({ error: "Internal server error" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    }
}

export async function DELETE(req) {
    try {
        const user = await getUserFromToken(req);
        if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
        });

        // Cek apakah admin
        const [rows] = await db.query("SELECT role FROM users WHERE id = ?", [user.id]);
        if (!rows.length || rows[0].role !== "admin") {
            return new Response(JSON.stringify({ error: "Forbidden" }), {
                status: 403,
                headers: { "Content-Type": "application/json" },
            });
        }

        const { id } = await req.json();
        if (!id) {
            return new Response(JSON.stringify({ error: "Missing feedback ID" }), {
                status: 400,
                headers: { "Content-Type": "application/json" },
            });
        }

        await db.query("DELETE FROM feedback WHERE id = ?", [id]);

        return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
        });
    } catch (error) {
        console.error("Delete feedback error:", error);
        return new Response(JSON.stringify({ error: "Internal server error" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    }
}