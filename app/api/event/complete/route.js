import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await req.json();
        const { player_id } = body || {};
        if (!player_id) return NextResponse.json({ error: "Missing player_id" }, { status: 400 });

        const [[p]] = await db.query(`SELECT * FROM players WHERE id = ?`, [player_id]);
        if (!p || p.user_id !== token.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

        await db.query(`UPDATE players SET status = 'completed', last_update = NOW() WHERE id = ?`, [player_id]);

        await db.query(
            `INSERT INTO players
            (user_id, mdl_user_id, event_tag, elearning_id, elearning_type, attempt_no, status, game_stage_progress, scenario_json)
            VALUES (?, ?, ?, ?, ?, ?, 'in_progress', NULL, JSON_OBJECT())`,
            [p.user_id, p.mdl_user_id, p.event_tag, p.elearning_id, p.elearning_type, p.attempt_no + 1]
        );

        const [rows] = await db.query(
            `SELECT * FROM players
            WHERE user_id = ? AND event_tag = ? AND elearning_id = ? AND elearning_type = ?
            ORDER BY attempt_no DESC
            LIMIT 1`,
            [p.user_id, p.event_tag, p.elearning_id, p.elearning_type]
        );

        return NextResponse.json({ ok: true, new_session: rows?.[0] || null });
    } catch (e) {
        console.error("POST /api/event/complete error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
