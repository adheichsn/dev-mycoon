import { db } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
    }

    try {
        const [rows] = await db.query(`
            SELECT name, username, location, job_position, trex
            FROM users
            WHERE id = ?
        `, [session.user.id]);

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
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
    }

    try {
        const body = await req.json();

        const { name, username, location, job_position, trex } = body;

        // Validasi input
        if (typeof name !== 'string' || name.trim() === '' || typeof username !== 'string' || username.trim() === '') {
            return new Response(JSON.stringify({ error: "Name and username are required" }), { status: 400 });
        }

        const [result] = await db.query(`
            UPDATE users 
            SET name = ?, username = ?, location = ?, job_position = ?, trex = ?
            WHERE id = ?
        `, [name.trim(), username.trim(), location || null, job_position || null, trex || null, session.user.id]);

        if (result.affectedRows === 0) {
            return new Response(JSON.stringify({ error: "User not found" }), { status: 404 });
        }

        return new Response(JSON.stringify({ message: "Profile updated" }), { status: 200 });
    } catch (error) {
        console.error("POST profile error:", error);
        return new Response(JSON.stringify({ error: "Internal Server Error" }), { status: 500 });
    }
}
