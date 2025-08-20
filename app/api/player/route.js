import { db } from "@/lib/db";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

// --- helper: ambil user dari Authorization: Bearer <token> ---
async function getUserFromToken(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.split(" ")[1];
    try {
        const payload = jwt.verify(token, JWT_SECRET);
        return payload; // wajib ada .id di payload
    } catch {
        return null;
    }
}

// --- helper: normalisasi angka (terima string/koma) ---
function toNumberOrNull(v) {
    if (v == null) return null;
    const n = Number(String(v).trim().replace(",", "."));
    return Number.isFinite(n) ? n : null;
}

export async function POST(req) {
    const connection = await db.getConnection();

    try {
        const user = await getUserFromToken(req);
        if (!user?.id) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
                status: 401,
                headers: { "Content-Type": "application/json" },
            });
        }

        const body = await req.json().catch(() => ({}));

        // payload utama untuk tabel players
        const {
            gameStageProgress,
            targetCompanySelected,
            ivcaCompanyResult,

            prospectingAndProfilingScore = 0,
            rapportScore = 0,
            probingScore = 0,
            solutionScore = 0,
            objectionAndClosingScore = 0,

            journalDatas = [],
            scenarioData = null,

            // sinkronisasi ke elearning_events (opsional → boleh null)
            elearningId = null,          // contoh: "999" | null
            elearningType = "game",      // contoh: "game" | "course" | null
            tagPrefix = "game"           // contoh: "digistar" → digistar:prospecting, dst
        } = body;

        // validasi user
        const [userRows] = await connection.execute(`SELECT id FROM users WHERE id = ?`, [user.id]);
        if (userRows.length === 0) {
            return new Response(JSON.stringify({ error: "User not found" }), {
                status: 404,
                headers: { "Content-Type": "application/json" },
            });
        }

        await connection.beginTransaction();

        // === 1) Simpan ke tabel players (persis alurmu) ===
        const [playerResult] = await connection.execute(
            `
      INSERT INTO players (
        user_id,
        game_stage_progress,
        target_company_selected,
        ivca_company_result,
        prospecting_and_profiling_score,
        rapport_score,
        probing_score,
        solution_score,
        objection_and_closing_score,
        scenario_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
            [
                user.id,
                gameStageProgress || null,
                targetCompanySelected || null,
                ivcaCompanyResult || null,
                toNumberOrNull(prospectingAndProfilingScore) ?? 0,
                toNumberOrNull(rapportScore) ?? 0,
                toNumberOrNull(probingScore) ?? 0,
                toNumberOrNull(solutionScore) ?? 0,
                toNumberOrNull(objectionAndClosingScore) ?? 0,
                scenarioData ? JSON.stringify(scenarioData) : null,
            ]
        );

        const playerId = playerResult.insertId;

        // === 2) Simpan journals (sama seperti punyamu) ===
        for (const journal of journalDatas || []) {
            if (journal?.gameStage && journal?.content) {
                await connection.execute(
                    `INSERT INTO player_journals (player_id, game_stage, content) VALUES (?, ?, ?)`,
                    [playerId, journal.gameStage, journal.content]
                );
            }
        }

        // === 3) Simpan scenario (sama seperti punyamu) ===
        if (scenarioData?.sceneScenarioDataRoots && Array.isArray(scenarioData.sceneScenarioDataRoots)) {
            for (const scene of scenarioData.sceneScenarioDataRoots) {
                await connection.execute(
                    `
          INSERT INTO scenes (scene_identity, stage, scene_progress, introduction_story, knowledge_gain, agent_ai_hint)
          VALUES (?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE scene_identity = scene_identity
          `,
                    [
                        scene.sceneIdentity,
                        scene.stage,
                        scene.sceneProgress,
                        scene.introductionStory,
                        scene.knowledgeGain || null,
                        scene.agentAIHint || null,
                    ]
                );

                const [sceneRow] = await connection.execute(
                    `SELECT id FROM scenes WHERE scene_identity = ?`,
                    [scene.sceneIdentity]
                );
                const sceneId = sceneRow[0]?.id;

                for (const dialogue of scene.dialogueData || []) {
                    await connection.execute(
                        `INSERT INTO dialogues (scene_id, speaker_name, narration_text) VALUES (?, ?, ?)`,
                        [sceneId, dialogue.speakerName, dialogue.narationText]
                    );
                }

                if (scene.decisionData) {
                    const [decisionResult] = await connection.execute(
                        `INSERT INTO decisions (scene_id, question) VALUES (?, ?)`,
                        [sceneId, scene.decisionData.question]
                    );
                    const decisionId = decisionResult.insertId;

                    for (const option of scene.decisionData.optionDatas || []) {
                        await connection.execute(
                            `INSERT INTO decision_options (decision_id, option_text, score, next_scene_identity)
               VALUES (?, ?, ?, ?)`,
                            [decisionId, option.optionText, option.score, option.nextSceneIdentity]
                        );
                    }
                }
            }
        }

        // === 4) Sinkronisasi skor per-stage ke elearning_events (elearningId/Type opsional) ===
        const pairs = [
            [toNumberOrNull(prospectingAndProfilingScore), "prospecting"],
            [toNumberOrNull(rapportScore), "rapport"],
            [toNumberOrNull(probingScore), "probing"],
            [toNumberOrNull(solutionScore), "solution"],
            [toNumberOrNull(objectionAndClosingScore), "closing"],
        ];

        for (const [val, tag] of pairs) {
            if (val != null) {
                await connection.execute(
                    `
          INSERT INTO elearning_events
            (user_id, event_tag, score, elearning_id, elearning_type, external_role, source, created_at)
          VALUES
            (?, ?, ?, ?, ?, ?, 'player-api', NOW())
          `,
                    [
                        user.id,
                        `${tagPrefix}:${tag}`,                                  // contoh: "game:probing" / "digistar:probing"
                        val,
                        elearningId != null ? String(elearningId).slice(0, 100) : null,
                        elearningType ? String(elearningType).slice(0, 100) : null,
                        user.role || null,
                    ]
                );
            }
        }

        // (opsional) total — kalau tidak mau, hapus blok ini
        const total =
            (toNumberOrNull(prospectingAndProfilingScore) ?? 0) +
            (toNumberOrNull(rapportScore) ?? 0) +
            (toNumberOrNull(probingScore) ?? 0) +
            (toNumberOrNull(solutionScore) ?? 0) +
            (toNumberOrNull(objectionAndClosingScore) ?? 0);

        await connection.execute(
            `
      INSERT INTO elearning_events
        (user_id, event_tag, score, elearning_id, elearning_type, external_role, source, created_at)
      VALUES
        (?, ?, ?, ?, ?, ?, 'player-api', NOW())
      `,
            [
                user.id,
                `${tagPrefix}:total`,
                total,
                elearningId != null ? String(elearningId).slice(0, 100) : null,
                elearningType ? String(elearningType).slice(0, 100) : null,
                user.role || null,
            ]
        );

        await connection.commit();

        return new Response(
            JSON.stringify({
                message: "Player + scenario saved, scores synced to elearning_events",
                playerId,
                syncedTags: ["prospecting", "rapport", "probing", "solution", "closing", "total"].map(
                    (t) => `${tagPrefix}:${t}`
                ),
                elearningId: elearningId ?? null,
                elearningType: elearningType ?? null,
            }),
            { status: 201, headers: { "Content-Type": "application/json" } }
        );
    } catch (err) {
        await connection.rollback();
        console.error("❌ Failed to save player:", err);
        return new Response(JSON.stringify({ error: "Internal server error" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    } finally {
        connection.release();
    }
}
