import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

// merge JSON partial ke kolom scenario_json (MySQL JSON_MERGE_PATCH)
async function mergeScenarioJson(playerId, patch) {
    await db.query(
        `UPDATE players
     SET scenario_json = JSON_MERGE_PATCH(COALESCE(scenario_json, JSON_OBJECT()), CAST(? AS JSON)),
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

        const [[player]] = await db.query(`SELECT * FROM players WHERE id = ? LIMIT 1`, [player_id]);
        if (!player || player.user_id !== token.id) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
        if (player.status !== "in_progress") {
            return NextResponse.json({ error: "Session not in progress" }, { status: 400 });
        }

        // Freeze pretest kalau sudah selesai
        const [[sj]] = await db.query(
            `SELECT JSON_EXTRACT(COALESCE(scenario_json, JSON_OBJECT()), '$.stages.pretest.finished') AS pretest_finished
       FROM players WHERE id = ?`,
            [player_id]
        );
        const pretestFinished = (sj?.pretest_finished === 1) || (sj?.pretest_finished === true);
        const stageKey = String(stage).toLowerCase();
        if (stageKey === "pretest" && pretestFinished) {
            return NextResponse.json({ ok: true, ignored: "pretest_already_finished" });
        }

        // (opsional) simpan ringkas skor terakhir
        const stageToColumn = { simulation: "last_score", posttest: "last_score" };
        const col = stageToColumn[stageKey] || null;
        if (col && Number.isFinite(score)) {
            await db.query(`UPDATE players SET \`${col}\` = ? WHERE id = ?`, [Number(score), player_id]);
        }

        const patch = {
            stages: {
                [stage]: {
                    updated_at: new Date().toISOString(),
                    ...(Number.isFinite(score) ? { score: Number(score) } : {}),
                    ...(Number.isFinite(maxScore) ? { maxScore: Number(maxScore) } : {}),
                    ...(payload ? { payload } : {}),
                    ...(finished ? { finished: true, finished_at: new Date().toISOString() } : {}),
                },
            },
            last_stage: stage,
        };

        // === KUNCI: tandai ada completion NON-pretest (event-tag tidak berpengaruh)
        const isPretest = stageKey === "pretest"; // exact match
        if (finished && !isPretest) {
            patch.summary = {
                any_non_pretest_finished: true,
                finished_stages: { [stage]: true }, // opsional
            };
        }

        await mergeScenarioJson(player_id, patch);

        await db.query(
            `UPDATE players SET game_stage_progress = ? WHERE id = ?`,
            [finished ? `${stage}_finished` : `${stage}_in_progress`, player_id]
        );

        // (opsional) catat best score per user-event di user_scores
        if (finished && !isPretest && Number.isFinite(score)) {
            await db.query(
                `
        INSERT INTO user_scores (user_id, event_tag, elearning_id, elearning_type, score)
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE score = GREATEST(score, VALUES(score)), timestamp = CURRENT_TIMESTAMP
        `,
                [
                    player.user_id,
                    player.event_tag || "",
                    player.elearning_id || "",
                    player.elearning_type || "",
                    Number(score),
                ]
            );
        }

        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("PATCH /api/event/stage error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
