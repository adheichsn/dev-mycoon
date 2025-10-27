import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { pushMyCoonScore } from "@/lib/mdl";

// helper: merge JSON ke players.scenario_json (MariaDB-friendly, tanpa CAST)
async function mergeScenarioJson(playerId, patch) {
    await db.query(
        `
    UPDATE players
    SET scenario_json = JSON_MERGE_PATCH(
          COALESCE(scenario_json, JSON_OBJECT()),
          ?
        ),
        last_update = NOW()
    WHERE id = ?
    `,
        [JSON.stringify(patch), playerId]
    );
}

// helper: nama stage -> kolom score di tabel players
const SCORE_COLUMN_BY_STAGE = {
    prospectingandprofiling: "prospecting_and_profiling_score",
    rapport: "rapport_score",
    probing: "probing_score",
    solution: "solution_score",
    objectionandclosing: "objection_and_closing_score",
};

// helper: hitung total final score dari row players
function sumStageScoresFromPlayerRow(p) {
    return (
        (Number(p.prospecting_and_profiling_score) || 0) +
        (Number(p.rapport_score) || 0) +
        (Number(p.probing_score) || 0) +
        (Number(p.solution_score) || 0) +
        (Number(p.objection_and_closing_score) || 0)
    );
}

export async function PATCH(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await req.json();
        const {
            player_id,
            stage,
            score,
            maxScore,
            payload,
            finished,
        } = body || {};

        if (!player_id || !stage) {
            return NextResponse.json(
                { error: "Missing required fields" },
                { status: 400 }
            );
        }

        // ambil row player
        const [[player]] = await db.query(
            `SELECT *
       FROM players
       WHERE id = ?
       LIMIT 1`,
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

        // protect pretest supaya gak diubah ulang
        const [[sj]] = await db.query(
            `
      SELECT JSON_EXTRACT(
        COALESCE(scenario_json, JSON_OBJECT()),
        '$.stages.pretest.finished'
      ) AS pretest_finished
      FROM players
      WHERE id = ?
      `,
            [player_id]
        );
        const pretestFinished =
            sj?.pretest_finished === 1 ||
            sj?.pretest_finished === true;

        const stageKey = String(stage).toLowerCase();
        if (stageKey === "pretest" && pretestFinished) {
            return NextResponse.json({
                ok: true,
                ignored: "pretest_already_finished",
            });
        }

        // score numeric yg dikirim Unity (bisa undefined / null)
        const numericScore = Number.isFinite(score)
            ? Number(score)
            : undefined;

        // 1. Simpan score per tahap (prospecting, rapport, dll) ke kolom players.*
        //    supaya kita bisa hitung total nanti.
        const perStageCol = SCORE_COLUMN_BY_STAGE[stageKey];
        if (perStageCol && Number.isFinite(numericScore)) {
            await db.query(
                `UPDATE players SET \`${perStageCol}\` = ? WHERE id = ?`,
                [numericScore, player_id]
            );
            // update object player di memory supaya sumStageScoresFromPlayerRow() up-to-date
            player[perStageCol] = numericScore;
        }

        // 2. Kalau stage ini adalah "simulation" atau "posttest", simpan ke last_score
        //    (legacy, biar gak hilang)
        const stageToColumn = {
            simulation: "last_score",
            posttest: "last_score",
        };
        const col = stageToColumn[stageKey] || null;
        if (col && Number.isFinite(numericScore)) {
            await db.query(
                `UPDATE players SET \`${col}\` = ? WHERE id = ?`,
                [numericScore, player_id]
            );
            player[col] = numericScore;
        }

        // 3. Hitung score final untuk stage "finish"
        //    - kalo Unity ngasih score langsung di event finish → pakai itu
        //    - kalau enggak, kita hitung sum dari semua sub-stage
        let finalStageScore = numericScore;
        if (finished && stageKey === "finish") {
            if (!Number.isFinite(finalStageScore)) {
                finalStageScore = sumStageScoresFromPlayerRow(player);
            }

            // simpan juga ke last_score supaya fallback gampang
            if (Number.isFinite(finalStageScore)) {
                await db.query(
                    `UPDATE players SET last_score = ? WHERE id = ?`,
                    [finalStageScore, player_id]
                );
                player.last_score = finalStageScore;
            }
        }

        // 4. Build patch JSON buat scenario_json
        //    - kalau stage == finish, kita mau taruh finalStageScore (bukan yang undefined)
        const patchStagePayload = {
            updated_at: new Date().toISOString(),
            ...(Number.isFinite(
                stageKey === "finish" ? finalStageScore : numericScore
            )
                ? {
                    score:
                        stageKey === "finish"
                            ? finalStageScore
                            : numericScore,
                }
                : {}),
            ...(Number.isFinite(maxScore) ? { maxScore: Number(maxScore) } : {}),
            ...(payload ? { payload } : {}),
            ...(finished
                ? { finished: true, finished_at: new Date().toISOString() }
                : {}),
        };

        const patch = {
            stages: {
                [stage]: patchStagePayload,
            },
            last_stage: stage,
        };

        const isPretest = stageKey === "pretest";
        if (finished && !isPretest) {
            patch.summary = {
                any_non_pretest_finished: true,
                finished_stages: { [stage]: true },
            };
        }

        await mergeScenarioJson(player_id, patch);

        // 5. Update progress string
        await db.query(
            `UPDATE players
       SET game_stage_progress = ?
       WHERE id = ?`,
            [
                finished
                    ? `${stage}_finished`
                    : `${stage}_in_progress`,
                player_id,
            ]
        );

        // 6. Update / insert best score per kombinasi user+event
        //    kita pakai finalStageScore kalau ini finish; kalau bukan finish pakai numericScore
        const bestScoreCandidate = Number.isFinite(finalStageScore)
            ? finalStageScore
            : numericScore;

        if (
            finished &&
            !isPretest &&
            Number.isFinite(bestScoreCandidate)
        ) {
            await db.query(
                `
        INSERT INTO user_scores
          (user_id, event_tag, elearning_id, elearning_type, score)
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          score = GREATEST(score, VALUES(score)),
          timestamp = CURRENT_TIMESTAMP
        `,
                [
                    player.user_id,
                    player.event_tag || "",
                    player.elearning_id || "",
                    player.elearning_type || "",
                    Number(bestScoreCandidate),
                ]
            );
        }

        // 7. Push ke MDL:
        //    - cuma sekali
        //    - hanya saat stage "finish" selesai
        //    - score yang dikirim = finalStageScore yang kita hitung di atas
        const [[flag]] = await db.query(
            `
      SELECT JSON_EXTRACT(
        COALESCE(scenario_json, JSON_OBJECT()),
        '$.summary.mdl_score_pushed'
      ) AS pushed
      FROM players
      WHERE id = ?
      `,
            [player_id]
        );
        const alreadyPushed =
            flag?.pushed === 1 || flag?.pushed === true;

        if (
            !alreadyPushed &&
            finished &&
            stageKey === "finish" &&
            Number.isFinite(finalStageScore)
        ) {
            // ambil mydigilearn_user_id
            let mdlUid = player.mdl_user_id || null;
            if (!mdlUid) {
                const [[u]] = await db.query(
                    `SELECT mydigilearn_user_id
           FROM users
           WHERE id = ?
           LIMIT 1`,
                    [player.user_id]
                );
                mdlUid = u?.mydigilearn_user_id || null;
            }

            const resp = await pushMyCoonScore({
                event_tag: player.event_tag || "",
                elearning_id: player.elearning_id || 0,
                elearning_type: player.elearning_type || "",
                user_id: player.user_id,
                mdl_user_id: mdlUid,
                score: Number(finalStageScore),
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
