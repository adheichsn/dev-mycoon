import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { pushMyCoonScore } from "@/lib/mdl";

async function mergeScenarioJson(playerId, patch) {
    await db.query(
        `UPDATE players
     SET scenario_json = JSON_MERGE_PATCH(COALESCE(scenario_json, JSON_OBJECT()), ?),
         last_update = NOW()
     WHERE id = ?`,
        [JSON.stringify(patch), playerId]
    );
}

export async function PATCH(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await req.json();
        const { player_id, stage, score, maxScore, payload, finished } = body || {};
        if (!player_id || !stage) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const [[player]] = await db.query(`SELECT * FROM players WHERE id=?`, [player_id]);
        if (!player) return NextResponse.json({ error: "Player not found" }, { status: 404 });

        // update score per stage
        const colMap = {
            prospecting: "prospecting_and_profiling_score",
            rapport: "rapport_score",
            probing: "probing_score",
            solution: "solution_score",
            objectionandclosing: "objection_and_closing_score",
            finish: "last_score",
        };

        const key = colMap[String(stage).toLowerCase()] || null;
        if (key && Number.isFinite(score)) {
            await db.query(`UPDATE players SET \`${key}\`=? WHERE id=?`, [Number(score), player_id]);
        }

        // simpan JSON ringkas
        await mergeScenarioJson(player_id, {
            stages: {
                [stage]: {
                    updated_at: new Date().toISOString(),
                    score: Number(score) || 0,
                    maxScore: Number(maxScore) || null,
                    finished: !!finished,
                },
            },
            last_stage: stage,
        });

        // hitung total skor
        const [[sum]] = await db.query(`
      SELECT
        COALESCE(prospecting_and_profiling_score,0)
        + COALESCE(rapport_score,0)
        + COALESCE(probing_score,0)
        + COALESCE(solution_score,0)
        + COALESCE(objection_and_closing_score,0)
        AS total
      FROM players WHERE id=?`, [player_id]);
        const totalScore = Number(sum?.total) || 0;

        // hanya kirim kalau benar-benar FINISH dan skor > 0
        if (finished && stage.toLowerCase() === "finish" && totalScore > 0) {
            const resp = await pushMyCoonScore({
                event_tag: player.event_tag,
                elearning_id: player.elearning_id,
                elearning_type: player.elearning_type,
                user_id: player.user_id,
                mdl_user_id: player.mdl_user_id,
                score: totalScore,
            });

            await mergeScenarioJson(player_id, {
                summary: {
                    mdl_score_pushed: resp.ok,
                    mdl_score_pushed_at: new Date().toISOString(),
                    mdl_score_push_response: resp,
                },
            });
        }

        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("PATCH /api/event/stage error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
