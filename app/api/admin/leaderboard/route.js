import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

export async function GET(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token || token.role !== "admin") {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const { searchParams } = new URL(req.url);
        const eventTag = searchParams.get("event-tag") || "";
        const elearningId = searchParams.get("elearning-id") || "";
        const elearningType = searchParams.get("elearning-type") || "";
        const limit = Math.min(Number(searchParams.get("limit") || 100), 1000);

        const [rows] = await db.query(
            `
            SELECT us.user_id, u.email, u.name, us.event_tag, us.elearning_id, us.elearning_type, us.score, us.timestamp
            FROM user_scores us
            JOIN users u ON u.id = us.user_id
            WHERE COALESCE(us.event_tag,'') = ?
                AND COALESCE(us.elearning_id,'') = ?
                AND COALESCE(us.elearning_type,'') = ?
            ORDER BY us.score DESC, us.timestamp ASC
            LIMIT ?
            `,
            [eventTag, elearningId, elearningType, limit]
        );

        return NextResponse.json(rows);
    } catch (e) {
        console.error("GET /api/admin/leaderboard error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
