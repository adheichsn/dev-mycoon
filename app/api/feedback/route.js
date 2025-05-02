import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST(req) {
    try {
        const session = await getServerSession(authOptions);

        if (!session) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
                status: 401,
            });
        }

        const body = await req.json();
        const { message, rating } = body;

        if (!message || !rating) {
            return new Response(JSON.stringify({ error: "Invalid input" }), {
                status: 400,
            });
        }

        const [result] = await db.execute(
            `INSERT INTO feedback (user_id, rating, message) VALUES (?, ?, ?)`,
            [session.user.id, rating, message]
        );

        return Response.json({ success: true, id: result.insertId });
    } catch (error) {
        console.error("POST /api/feedback error:", error);
        return new Response(JSON.stringify({ error: "Internal Server Error" }), {
            status: 500,
        });
    }
}

