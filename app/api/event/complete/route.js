import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { pushMyCoonScore } from "@/lib/mdl";

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { player_id } = await req.json();
        const [[player]] = await db.query(`SELECT * FROM players WHERE id=?`, [player_id]);
        if (!player) return NextResponse.json({ error: "Not found" }, { status: 404 });

        // hitung total skor
        const [[sum]] = await db.query(`
        SELECT
            COALESCE(last_score,
            prospecting_and_profiling_score +
            rapport_score +
            probing_score +
            solution_score +
            objection_and_closing_score
            ) AS total
        FROM players WHERE id=?`, [player_id]);
        const finalScore = Number(sum?.total) || 0;

        if (finalScore > 0 && player.event_tag && player.elearning_id) {
            const resp = await pushMyCoonScore({
                event_tag: player.event_tag,
                elearning_id: player.elearning_id,
                elearning_type: player.elearning_type,
                user_id: player.user_id,
                mdl_user_id: player.mdl_user_id,
                score: finalScore,
            });

            await db.query(
                `UPDATE players
                SET scenario_json = JSON_MERGE_PATCH(
                COALESCE(scenario_json, JSON_OBJECT()),
                ?
                ),
                status = 'completed'
                WHERE id=?`,
                [
                    JSON.stringify({
                        summary: {
                            mdl_score_pushed: resp.ok,
                            mdl_score_pushed_at: new Date().toISOString(),
                            mdl_score_push_response: resp,
                        },
                    }),
                    player_id,
                ]
            );
        }

        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("POST /api/event/complete error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
