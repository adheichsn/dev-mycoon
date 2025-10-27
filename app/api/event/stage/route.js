import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { pushMyCoonScore } from "@/lib/mdl";

export const dynamic = "force-dynamic";

// JSON merge helper (tanpa CAST(? AS JSON) → aman MariaDB)
async function mergeScenarioJson(playerId, patch) {
    await db.query(
        `
    UPDATE players
    SET scenario_json = JSON_MERGE_PATCH(COALESCE(scenario_json, JSON_OBJECT()), ?),
        last_update = NOW()
    WHERE id = ?
    `,
        [JSON.stringify(patch), playerId]
    );
}

function normStage(s) {
    if (!s) return "";
    const x = String(s).trim().toLowerCase().replace(/\s+/g, "");
    if (x.startsWith("simulation")) return "simulation";
    if (x.startsWith("pretest")) return "pretest";
    if (x.startsWith("posttest")) return "posttest";
    if (x.includes("objection")) return "objectionandclosing";
    if (x.includes("prospecting")) return "prospectingandprofiling";
    return x;
}

function mapStageToColumn(stageKey) {
    switch (stageKey) {
        case "prospectingandprofiling": return "prospecting_and_profiling_score";
        case "rapport": return "rapport_score";
        case "probing": return "probing_score";
        case "solution": return "solution_score";
        case "objectionandclosing": return "objection_and_closing_score";
        case "finish": return "last_score"; // biasanya Unity tidak kirim score di FINISH, tapi kita tetap mapping
        default: return null;
    }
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

        const [[player]] = await db.query(`SELECT * FROM players WHERE id=? LIMIT 1`, [player_id]);
        if (!player || player.user_id !== token.id) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
        if (player.status !== "in_progress") {
            return NextResponse.json({ error: "Session not in progress" }, { status: 400 });
        }

        // Auto-fix: pastikan context MDL selalu ada (ambil dari users bila perlu)
        if (!player.mdl_user_id || !player.event_tag || !player.elearning_id || player.elearning_type == null) {
            const [[u]] = await db.query(
                `SELECT mydigilearn_user_id FROM users WHERE id=? LIMIT 1`,
                [player.user_id]
            );
            const patchCtx = {
                event_tag: player.event_tag || "",
                elearning_id: player.elearning_id || "",
                elearning_type: player.elearning_type ?? "",
                mdl_user_id: player.mdl_user_id || (u?.mydigilearn_user_id || null),
            };
            if (
                patchCtx.event_tag !== player.event_tag ||
                patchCtx.elearning_id !== player.elearning_id ||
                (patchCtx.elearning_type ?? "") !== (player.elearning_type ?? "") ||
                patchCtx.mdl_user_id !== player.mdl_user_id
            ) {
                await db.query(
                    `UPDATE players SET event_tag=?, elearning_id=?, elearning_type=?, mdl_user_id=? WHERE id=?`,
                    [
                        patchCtx.event_tag,
                        patchCtx.elearning_id,
                        patchCtx.elearning_type ?? "",
                        patchCtx.mdl_user_id,
                        player.id,
                    ]
                );
                Object.assign(player, patchCtx);
            }
        }

        const stageKey = normStage(stage);
        const col = mapStageToColumn(stageKey);
        const numericScore = Number(score);
        const numericMax = Number(maxScore);

        // Update kolom ringkas per-stage bila ada skor dari Unity
        if (col && Number.isFinite(numericScore)) {
            await db.query(`UPDATE players SET \`${col}\`=? WHERE id=?`, [numericScore, player_id]);
        }

        // Simpan snapshot ke scenario_json
        await mergeScenarioJson(player_id, {
            stages: {
                [stageKey || String(stage).toLowerCase()]: {
                    updated_at: new Date().toISOString(),
                    ...(Number.isFinite(numericScore) ? { score: numericScore } : {}),
                    ...(Number.isFinite(numericMax) ? { maxScore: numericMax } : {}),
                    ...(payload ? { payload } : {}),
                    ...(finished ? { finished: true, finished_at: new Date().toISOString() } : {}),
                },
            },
            last_stage: stageKey || String(stage).toLowerCase(),
        });

        // Update progress singkat
        await db.query(
            `UPDATE players SET game_stage_progress=? WHERE id=?`,
            [finished ? `${stageKey}_finished` : `${stageKey}_in_progress`, player_id]
        );

        // Rehitung totalScore SETELAH update kolom
        const [[sum]] = await db.query(
            `
      SELECT
        COALESCE(prospecting_and_profiling_score,0)
        + COALESCE(rapport_score,0)
        + COALESCE(probing_score,0)
        + COALESCE(solution_score,0)
        + COALESCE(objection_and_closing_score,0) AS total
      FROM players WHERE id=? LIMIT 1
      `,
            [player_id]
        );
        const totalScore = Number(sum?.total || 0);

        // 🆕 Pastikan last_score otomatis terisi total saat FINISH
        const isFinish = stageKey === "finish";
        if (isFinish && totalScore > 0) {
            await db.query(`UPDATE players SET last_score=? WHERE id=?`, [totalScore, player_id]);
        }

        // Push ke MDL sekali saja saat FINISH & score valid > 0 & context lengkap
        const contextOk =
            !!(player.event_tag && player.elearning_id && (player.elearning_type ?? "") !== "" && player.mdl_user_id);

        if (finished && isFinish && totalScore > 0 && contextOk) {
            const resp = await pushMyCoonScore({
                event_tag: player.event_tag,
                elearning_id: player.elearning_id,
                elearning_type: player.elearning_type,
                user_id: player.user_id,
                mdl_user_id: player.mdl_user_id,
                score: totalScore,
            });

            const pushedOk = !!resp?.ok;
            await mergeScenarioJson(player_id, {
                summary: {
                    mdl_score_pushed: pushedOk,
                    mdl_score_pushed_at: new Date().toISOString(),
                    mdl_score_push_response: {
                        ok: pushedOk,
                        status: resp?.status ?? null,
                        error: resp?.error ?? null,
                        message: resp?.json?.message ?? null,
                    },
                },
            });
        } else if (finished && isFinish && (!contextOk || totalScore <= 0)) {
            // Tandai pending kalau finish tapi belum bisa push (biar bisa di-retry)
            await mergeScenarioJson(player_id, {
                summary: {
                    mdl_score_pushed: false,
                    mdl_score_pending: true,
                    mdl_score_pending_reason: !contextOk
                        ? "missing_mdl_context"
                        : "non_positive_or_missing_score",
                    mdl_score_pushed_at: new Date().toISOString(),
                },
            });
        }

        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("PATCH /api/event/stage error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
