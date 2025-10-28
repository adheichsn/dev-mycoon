// /app/api/event/stage/route.js
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { pushMyCoonScore } from "@/lib/mdl";

export const dynamic = "force-dynamic";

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
        case "prospectingandprofiling":
            return "prospecting_and_profiling_score";
        case "rapport":
            return "rapport_score";
        case "probing":
            return "probing_score";
        case "solution":
            return "solution_score";
        case "objectionandclosing":
            return "objection_and_closing_score";
        case "finish":
            return "last_score";
        default:
            return null;
    }
}

export async function PATCH(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token)
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await req.json();
        const { player_id, stage, score, maxScore, payload, finished } = body || {};
        if (!player_id || !stage) {
            return NextResponse.json(
                { error: "Missing required fields" },
                { status: 400 }
            );
        }

        // ambil row player
        const [[player]] = await db.query(
            `SELECT * FROM players WHERE id=? LIMIT 1`,
            [player_id]
        );
        if (!player || player.user_id !== token.id) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
        if (player.status !== "in_progress") {
            return NextResponse.json(
                { error: "Session not in progress" },
                { status: 400 }
            );
        }

        // pastikan minimal mdl_user_id kebawa dari tabel users
        const [[u]] = await db.query(
            `SELECT mydigilearn_user_id FROM users WHERE id=? LIMIT 1`,
            [player.user_id]
        );

        await db.query(
            `
      UPDATE players
      SET
        event_tag      = IFNULL(NULLIF(?, ''), event_tag),
        elearning_id   = IFNULL(NULLIF(?, ''), elearning_id),
        elearning_type = IFNULL(NULLIF(?, ''), elearning_type),
        mdl_user_id    = IFNULL(?, mdl_user_id)
      WHERE id = ?
    `,
            [
                player.event_tag || "",
                player.elearning_id || "",
                player.elearning_type ?? "",
                player.mdl_user_id || u?.mydigilearn_user_id || null,
                player.id,
            ]
        );

        // refresh player agar kita pegang data terbaru
        {
            const [[p2]] = await db.query(
                `SELECT * FROM players WHERE id=? LIMIT 1`,
                [player.id]
            );
            if (p2) Object.assign(player, p2);
        }

        // normalisasi nama stage
        const stageKey = normStage(stage);
        const col = mapStageToColumn(stageKey);
        const numericScore = Number(score);
        const numericMax = Number(maxScore);

        // simpan skor stage spesifik ke kolomnya
        if (col && Number.isFinite(numericScore)) {
            await db.query(`UPDATE players SET \`${col}\`=? WHERE id=?`, [
                numericScore,
                player_id,
            ]);
        }

        // simpan state stage ini ke scenario_json
        await mergeScenarioJson(player_id, {
            stages: {
                [stageKey || String(stage).toLowerCase()]: {
                    updated_at: new Date().toISOString(),
                    ...(Number.isFinite(numericScore) ? { score: numericScore } : {}),
                    ...(Number.isFinite(numericMax) ? { maxScore: numericMax } : {}),
                    ...(payload ? { payload } : {}),
                    ...(finished
                        ? { finished: true, finished_at: new Date().toISOString() }
                        : {}),
                },
            },
            last_stage: stageKey || String(stage).toLowerCase(),
        });

        // update progress untuk UI
        await db.query(
            `UPDATE players SET game_stage_progress=? WHERE id=?`,
            [finished ? `${stageKey}_finished` : `${stageKey}_in_progress`, player_id]
        );

        // hitung ulang total score kumulatif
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

        // sinkronkan last_score biar selalu sama dengan total kumulatif
        await db.query(`UPDATE players SET last_score=? WHERE id=?`, [
            totalScore,
            player_id,
        ]);

        // kalau ini stage "finish" dan user memang kelar, coba push ke MDL
        const isFinish = stageKey === "finish";

        if (finished && isFinish) {
            // ==== 1. fallback mdl_user_id dari tabel users, kalau belum punya
            if (!player.mdl_user_id && u?.mydigilearn_user_id) {
                player.mdl_user_id = u.mydigilearn_user_id;
            }

            // ==== 2. fallback context dari attempt user yang lain yang sudah lengkap
            const [[ctx]] = await db.query(
                `
        SELECT event_tag, elearning_id, elearning_type, mdl_user_id
        FROM players
        WHERE user_id=?
          AND COALESCE(event_tag,'')<>'' 
          AND COALESCE(elearning_id,'')<>''
        ORDER BY id DESC
        LIMIT 1
        `,
                [player.user_id]
            );

            if (ctx) {
                player.event_tag =
                    player.event_tag || ctx.event_tag || "";
                player.elearning_id =
                    player.elearning_id || ctx.elearning_id || "";
                player.elearning_type =
                    (player.elearning_type ?? "") ||
                    (ctx.elearning_type ?? "");
                player.mdl_user_id =
                    player.mdl_user_id || ctx.mdl_user_id || player.mdl_user_id;
            }

            // context minimal yang harus ada supaya MDL mau tally score
            const contextOk =
                !!player.event_tag &&
                !!player.elearning_id &&
                !!player.mdl_user_id;

            if (totalScore > 0 && contextOk) {
                const resp = await pushMyCoonScore({
                    event_tag: player.event_tag,
                    elearning_id: player.elearning_id,
                    elearning_type: player.elearning_type,
                    user_id: player.user_id,          // id myCoon
                    mdl_user_id: player.mdl_user_id,  // mydigilearn_user_id
                    score: totalScore,
                });

                const pushedOk = !!resp?.ok;
                await mergeScenarioJson(player_id, {
                    summary: {
                        mdl_score_payload: resp?.payload || null,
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
            } else {
                // tandai pending, supaya /event/retry-push bisa ngedorong ulang
                await mergeScenarioJson(player_id, {
                    summary: {
                        mdl_score_pushed: false,
                        mdl_score_pending: true,
                        mdl_score_pending_reason:
                            totalScore <= 0
                                ? "non_positive_or_missing_score"
                                : "missing_mdl_context",
                        mdl_score_pushed_at: new Date().toISOString(),
                    },
                });
            }
        }

        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("PATCH /api/event/stage error:", e);
        return NextResponse.json(
            { error: "Internal Server Error" },
            { status: 500 }
        );
    }
}
