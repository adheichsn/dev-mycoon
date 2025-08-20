import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(req) {
    const body = await req.json().catch(() => ({}));
    const { userId, elearningId, elearningType = "game", tagPrefix = "game" } = body;

    if (!userId || !elearningId)
        return NextResponse.json({ error: "userId & elearningId required" }, { status: 400 });

    // ambil players terbaru user
    const [rows] = await db.query(
        `SELECT * FROM players WHERE user_id=? ORDER BY id DESC LIMIT 1`, [userId]
    );
    if (!rows.length) return NextResponse.json({ error: "No players row" }, { status: 404 });

    const p = rows[0];
    const pairs = [
        ["prospecting_and_profiling_score", "prospecting"],
        ["rapport_score", "rapport"],
        ["probing_score", "probing"],
        ["solution_score", "solution"],
        ["objection_and_closing_score", "closing"],
        ["total_score", "total"]
    ];

    for (const [field, tag] of pairs) {
        const val = p[field];
        if (val != null) {
            await db.query(
                `INSERT INTO elearning_events
                    (user_id, event_tag, score, elearning_id, elearning_type, source, created_at)
                    VALUES (?, ?, ?, ?, ?, 'sync-players', NOW())`,
                [userId, `${tagPrefix}:${tag}`, val, String(elearningId), elearningType]
            );
        }
    }

    return NextResponse.json({ ok: true });
}
