import { db } from '@/lib/db';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;

// Ambil user dari header Authorization Bearer Token
async function getUserFromToken(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;

    const token = authHeader.split(" ")[1];
    try {
        return jwt.verify(token, JWT_SECRET); // JWT harus punya 'id' di payload
    } catch {
        return null;
    }
}

export async function POST(req) {
    const connection = await db.getConnection();

    try {
        const user = await getUserFromToken(req);
        if (!user) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
                status: 401,
                headers: { "Content-Type": "application/json" },
            });
        }

        const body = await req.json();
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
            scenarioData = null
        } = body;

        // Pastikan user valid
        const [userRows] = await connection.execute(`SELECT id FROM users WHERE id = ?`, [user.id]);
        if (userRows.length === 0) {
            return new Response(JSON.stringify({ error: "User not found" }), {
                status: 404,
                headers: { "Content-Type": "application/json" },
            });
        }

        await connection.beginTransaction();

        // Simpan player
        const [playerResult] = await connection.execute(`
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
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            user.id,
            gameStageProgress || null,
            targetCompanySelected || null,
            ivcaCompanyResult || null,
            prospectingAndProfilingScore,
            rapportScore,
            probingScore,
            solutionScore,
            objectionAndClosingScore,
            scenarioData ? JSON.stringify(scenarioData) : null
        ]);

        const playerId = playerResult.insertId;

        // Simpan journals
        for (const journal of journalDatas) {
            if (journal.gameStage && journal.content) {
                await connection.execute(`
                    INSERT INTO player_journals (player_id, game_stage, content)
                    VALUES (?, ?, ?)
                `, [playerId, journal.gameStage, journal.content]);
            }
        }

        // Simpan skenario ke relational tables
        if (scenarioData?.sceneScenarioDataRoots && Array.isArray(scenarioData.sceneScenarioDataRoots)) {
            for (const scene of scenarioData.sceneScenarioDataRoots) {
                await connection.execute(`
                    INSERT INTO scenes (scene_identity, stage, scene_progress, introduction_story, knowledge_gain, agent_ai_hint)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE scene_identity = scene_identity
                `, [
                    scene.sceneIdentity,
                    scene.stage,
                    scene.sceneProgress,
                    scene.introductionStory,
                    scene.knowledgeGain || null,
                    scene.agentAIHint || null
                ]);

                const [sceneRow] = await connection.execute(
                    `SELECT id FROM scenes WHERE scene_identity = ?`,
                    [scene.sceneIdentity]
                );
                const sceneId = sceneRow[0]?.id;

                // Simpan dialogues
                for (const dialogue of scene.dialogueData || []) {
                    await connection.execute(`
                        INSERT INTO dialogues (scene_id, speaker_name, narration_text)
                        VALUES (?, ?, ?)
                    `, [sceneId, dialogue.speakerName, dialogue.narationText]);
                }

                // Simpan decisions dan optionDatas
                if (scene.decisionData) {
                    const [decisionResult] = await connection.execute(`
                        INSERT INTO decisions (scene_id, question)
                        VALUES (?, ?)
                    `, [sceneId, scene.decisionData.question]);

                    const decisionId = decisionResult.insertId;

                    for (const option of scene.decisionData.optionDatas || []) {
                        await connection.execute(`
                            INSERT INTO decision_options (decision_id, option_text, score, next_scene_identity)
                            VALUES (?, ?, ?, ?)
                        `, [
                            decisionId,
                            option.optionText,
                            option.score,
                            option.nextSceneIdentity
                        ]);
                    }
                }
            }
        }

        await connection.commit();
        return new Response(JSON.stringify({ message: "Player + scenario saved", playerId }), {
            status: 201,
            headers: { "Content-Type": "application/json" },
        });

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