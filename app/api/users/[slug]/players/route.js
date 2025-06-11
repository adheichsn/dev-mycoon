import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) return parseInt(slug, 10);
    try {
        const { payload } = await jwtVerify(slug, new TextEncoder().encode(SECRET));
        return payload?.id ?? null;
    } catch {
        return null;
    }
}

export async function POST(req, { params }) {
    const userId = await resolveUserId(params.slug);
    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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

    await db.beginTransaction();

    try {
        // Save player
        const [result] = await db.execute(`
            INSERT INTO players (
                user_id, game_stage_progress, target_company_selected,
                ivca_company_result, prospecting_and_profiling_score,
                rapport_score, probing_score, solution_score,
                objection_and_closing_score, scenario_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
            scenarioData ? JSON.stringify(scenarioData) : null
        ]);
        const playerId = result.insertId;

        // Save journals (batch)
        const journalInserts = journalDatas
            .filter(j => j?.gameStage && j?.content)
            .map(j => [playerId, j.gameStage, j.content]);

        if (journalInserts.length) {
            await db.query(`
                INSERT INTO player_journals (player_id, game_stage, content)
                VALUES ?
            `, [journalInserts]);
        }

        // Prepare scene-related inserts
        const sceneIdMap = new Map();
        const dialogueBuffer = [];
        const decisionBuffer = [];
        const decisionOptionsBuffer = [];

        for (const scene of scenarioData?.sceneScenarioDataRoots || []) {
            await db.execute(`
                INSERT IGNORE INTO scenes (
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
                const [[sceneRow]] = await db.query(
                    `SELECT id FROM scenes WHERE scene_identity = ? LIMIT 1`,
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
            await db.query(`
                INSERT INTO dialogues (scene_id, speaker_name, narration_text)
                VALUES ?
            `, [dialogueBuffer]);
        }

        for (const decision of decisionBuffer) {
            const [dResult] = await db.execute(`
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
            await db.query(`
                INSERT INTO decision_options (
                    decision_id, option_text, score, next_scene_identity
                ) VALUES ?
            `, [decisionOptionsBuffer]);
        }

        // Badge Evaluation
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
            const [[badge]] = await db.query(
                `SELECT id FROM badges WHERE label = ?`, [label]
            );

            if (badge) {
                const [existing] = await db.query(
                    `SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?`,
                    [userId, badge.id]
                );

                if (existing.length === 0) {
                    await db.query(`
                        INSERT INTO user_badges (user_id, badge_id)
                        VALUES (?, ?)
                    `, [userId, badge.id]);
                }
            }
        }

        await db.commit();

        return NextResponse.json({
            message: "Player created successfully",
            playerId,
            journalCount: journalInserts.length
        }, { status: 201 });

    } catch (err) {
        await db.rollback();
        return NextResponse.json({
            error: "Failed to create player",
            detail: err.message
        }, { status: 500 });
    }
}
