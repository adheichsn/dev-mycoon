import {db} from "@/lib/db";
import {NextResponse} from "next/server";
import {jwtVerify} from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) return parseInt(slug, 10);
    try {
        const {payload} = await jwtVerify(slug, new TextEncoder().encode(SECRET));
        return payload?.id ?? null;
    } catch {
        return null;
    }
}

async function resolveParameter(slug) {
    if (/^\d+$/.test(slug)) return parseInt(slug, 10);
    try {
        const {payload} = await jwtVerify(slug, new TextEncoder().encode(SECRET));
        return payload ?? null;
    } catch {
        return null;
    }
}

export async function POST(req, context) {
    const {params} = context;
    const userId = await resolveUserId(params.slug);
    if (!userId) {
        return NextResponse.json({error: "Unauthorized"}, {status: 401});
    }
    const payload = await resolveParameter(params.slug);

    const body = await req.json();
    const {
        gameStageProgress,
        targetCompanySelected,
        ivcaCompanyResult,
        scenarioData,
        journalDatas = [],
        prospectingAndProfilingScore,
        rapportScore,
        probingScore,
        solutionScore,
        objectionAndClosingScore,
    } = body;

    const parseScore = val => isNaN(Number(val)) ? 0 : Number(val);

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [result] = await connection.execute(`
            INSERT INTO players (user_id, game_stage_progress, target_company_selected,
                                 ivca_company_result, prospecting_and_profiling_score,
                                 rapport_score, probing_score, solution_score,
                                 objection_and_closing_score, scenario_json, event_tag,
                                 elearning_id, elearning_type, mdl_user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY
            UPDATE
                game_stage_progress =
            VALUES (game_stage_progress), target_company_selected =
            VALUES (target_company_selected), ivca_company_result =
            VALUES (ivca_company_result), prospecting_and_profiling_score =
            VALUES (prospecting_and_profiling_score), rapport_score =
            VALUES (rapport_score), probing_score =
            VALUES (probing_score), solution_score =
            VALUES (solution_score), objection_and_closing_score =
            VALUES (objection_and_closing_score), scenario_json =
            VALUES (scenario_json);
        `, [
            userId,
            gameStageProgress,
            targetCompanySelected,
            ivcaCompanyResult,
            parseScore(prospectingAndProfilingScore),
            parseScore(rapportScore),
            parseScore(probingScore),
            parseScore(solutionScore),
            parseScore(objectionAndClosingScore),
            scenarioData ? JSON.stringify(scenarioData) : null,
            payload?.event_tag || null,
            payload?.elearning_id || null,
            payload?.elearning_type || null,
            payload?.mydigilearn_user_id || null
        ]);

        let playerId = result.insertId;
        if (playerId === 0) {
            const [existingRows] = await connection.execute(`
                        SELECT id
                        FROM players
                        WHERE user_id = ?
                          AND event_tag = ?
                          AND elearning_id = ?
                          AND elearning_type = ? LIMIT 1
                `, [
                    userId,
                    payload?.event_tag || null,
                    payload?.elearning_id || null,
                    payload?.elearning_type || null
                ]
            );
            console.log(existingRows)
            playerId = existingRows[0]?.id;
        }

        // Save journals
        const journalInserts = journalDatas
            .filter(j => j?.gameStage && j?.content)
            .map(j => [playerId, j.gameStage, j.content]);

        if (journalInserts.length) {
            await connection.query(`
                INSERT INTO player_journals (player_id, game_stage, content)
                VALUES ?
            `, [journalInserts]);
        }

        const sceneIdMap = new Map();
        const dialogueBuffer = [];
        const decisionBuffer = [];
        const decisionOptionsBuffer = [];

        for (const scene of scenarioData?.sceneScenarioDataRoots || []) {
            await connection.execute(`
                INSERT
                IGNORE INTO scenes (
                    scene_identity, stage, scene_progress, introduction_story,
                    knowledge_gain, agent_ai_hint
                ) VALUES (?, ?, ?, ?, ?, ?)
            `, [
                scene.sceneIdentity,
                scene.stage,
                scene.sceneProgress,
                scene.introductionStory,
                scene.knowledgeGain || null,
                scene.agentAIHint || null
            ]);

            let sceneId = sceneIdMap.get(scene.sceneIdentity);
            if (!sceneId) {
                const [[sceneRow]] = await connection.query(
                    `SELECT id
                     FROM scenes
                     WHERE scene_identity = ? LIMIT 1`,
                    [scene.sceneIdentity]
                );
                sceneId = sceneRow?.id;
                if (!sceneId) continue;
                sceneIdMap.set(scene.sceneIdentity, sceneId);
            }

            for (const d of scene.dialogueData || []) {
                dialogueBuffer.push([sceneId, d.speakerName, d.narationText]);
            }

            if (scene.decisionData) {
                decisionBuffer.push({
                    sceneId,
                    question: scene.decisionData.question,
                    options: scene.decisionData.optionDatas || []
                });
            }
        }

        if (dialogueBuffer.length) {
            await connection.query(`
                INSERT INTO dialogues (scene_id, speaker_name, narration_text)
                VALUES ?
            `, [dialogueBuffer]);
        }

        for (const decision of decisionBuffer) {
            const [dResult] = await connection.execute(`
                INSERT INTO decisions (scene_id, question)
                VALUES (?, ?)
            `, [decision.sceneId, decision.question]);

            const decisionId = dResult.insertId;

            for (const o of decision.options) {
                decisionOptionsBuffer.push([
                    decisionId,
                    o.optionText,
                    o.score,
                    o.nextSceneIdentity
                ]);
            }
        }

        if (decisionOptionsBuffer.length) {
            await connection.query(`
                INSERT INTO decision_options (decision_id, option_text, score, next_scene_identity)
                VALUES ?
            `, [decisionOptionsBuffer]);
        }

        // Badge evaluation
        const scores = [
            parseScore(prospectingAndProfilingScore),
            parseScore(rapportScore),
            parseScore(probingScore),
            parseScore(solutionScore),
            parseScore(objectionAndClosingScore),
        ];

        let gold = 0, silver = 0, bronze = 0;
        for (const score of scores) {
            if (score >= 16) gold++;
            else if (score >= 12) silver++;
            else bronze++;
        }

        const badgesToAssign = new Set();
        if (gold === 5) {
            badgesToAssign.add("Consultative Master");
            badgesToAssign.add("Strategic Challenger");
            badgesToAssign.add("Engaged Collaborator");
            badgesToAssign.add("Learning Advocate");
        } else if (gold >= 3) {
            badgesToAssign.add("Strategic Challenger");
            badgesToAssign.add("Engaged Collaborator");
            badgesToAssign.add("Learning Advocate");
        } else if (gold === 2) {
            badgesToAssign.add("Engaged Collaborator");
            badgesToAssign.add("Learning Advocate");
        } else if (gold === 0 && silver === 0 && bronze === 5) {
            badgesToAssign.add("Learning Advocate");
        }

        for (const label of badgesToAssign) {
            const [[badge]] = await connection.query(
                `SELECT id
                 FROM badges
                 WHERE label = ?`, [label]
            );

            if (badge) {
                const [existing] = await connection.query(
                    `SELECT id
                     FROM user_badges
                     WHERE user_id = ?
                       AND badge_id = ?`,
                    [userId, badge.id]
                );

                if (existing.length === 0) {
                    await connection.query(`
                        INSERT INTO user_badges (user_id, badge_id)
                        VALUES (?, ?)
                    `, [userId, badge.id]);
                }
            }
        }

        await connection.commit();
        return NextResponse.json({
            message: "Player created successfully",
            playerId,
            journalCount: journalInserts.length
        }, {status: 201});

    } catch (err) {
        await connection.rollback();
        console.error("🔥 Error saat simpan player:", err);
        return NextResponse.json({
            error: "Failed to create player",
            detail: err.message
        }, {status: 500});
    } finally {
        connection.release();
    }
}
