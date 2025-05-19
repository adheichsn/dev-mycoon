import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// 🔐 Resolve user ID dari slug (angka atau token)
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

    try {
        // Simpan player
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

        // Simpan journals jika ada
        const journalInserts = journalDatas
            .filter(j => j?.gameStage && j?.content)
            .map(j => [playerId, j.gameStage, j.content]);

        if (journalInserts.length) {
            await db.query(`
                INSERT INTO player_journals (player_id, game_stage, content)
                VALUES ?
            `, [journalInserts]);
        }

        // Simpan scenes dan detailnya jika ada
        if (scenarioData?.sceneScenarioDataRoots?.length) {
            for (const scene of scenarioData.sceneScenarioDataRoots) {
                await db.execute(`
                    INSERT IGNORE INTO scenes (scene_identity, stage, scene_progress, introduction_story, knowledge_gain, agent_ai_hint)
                    VALUES (?, ?, ?, ?, ?, ?)
                `, [
                    scene.sceneIdentity,
                    scene.stage,
                    scene.sceneProgress,
                    scene.introductionStory,
                    scene.knowledgeGain || null,
                    scene.agentAIHint || null
                ]);

                const [idRow] = await db.execute(
                    `SELECT id FROM scenes WHERE scene_identity = ?`,
                    [scene.sceneIdentity]
                );
                const sceneId = idRow[0]?.id;
                if (!sceneId) continue;

                for (const d of scene.dialogueData || []) {
                    await db.execute(`
                        INSERT INTO dialogues (scene_id, speaker_name, narration_text)
                        VALUES (?, ?, ?)
                    `, [sceneId, d.speakerName, d.narationText]);
                }

                if (scene.decisionData) {
                    const [dResult] = await db.execute(`
                        INSERT INTO decisions (scene_id, question)
                        VALUES (?, ?)
                    `, [sceneId, scene.decisionData.question]);

                    const decisionId = dResult.insertId;

                    for (const o of scene.decisionData.optionDatas || []) {
                        await db.execute(`
                            INSERT INTO decision_options (decision_id, option_text, score, next_scene_identity)
                            VALUES (?, ?, ?, ?)
                        `, [
                            decisionId,
                            o.optionText,
                            o.score,
                            o.nextSceneIdentity
                        ]);
                    }
                }
            }
        }

        // Evaluasi multi badge dari 5 score utama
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

        // 1. Consultative Master → semua gold
        if (gold === 5) {
            badgesToAssign.add("Consultative Master");
            badgesToAssign.add("Strategic Challenger");
            badgesToAssign.add("Engaged Collaborator");
            badgesToAssign.add("Learning Advocate");
        }
        // 2. Strategic Challenger → gold 3-4
        else if (gold >= 3) {
            badgesToAssign.add("Strategic Challenger");
            badgesToAssign.add("Engaged Collaborator");
            badgesToAssign.add("Learning Advocate");
        }
        // 3. Engaged → gold 2
        else if (gold === 2) {
            badgesToAssign.add("Engaged Collaborator");
            badgesToAssign.add("Learning Advocate");
        }
        // 4. Learning Advocate → bronze semua
        else if (gold === 0 && silver === 0 && bronze === 5) {
            badgesToAssign.add("Learning Advocate");
        }

        // 🔄 Simpan ke database
        for (const label of badgesToAssign) {
            const [[badge]] = await db.query(`SELECT id FROM badges WHERE label = ?`, [label]);

            if (badge) {
                const [existing] = await db.query(
                    `SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?`,
                    [userId, badge.id]
                );

                if (existing.length === 0) {
                    await db.query(
                        `INSERT INTO user_badges (user_id, badge_id) VALUES (?, ?)`,
                        [userId, badge.id]
                    );
                }
            }
        }

        return NextResponse.json({
            message: "Player created successfully",
            playerId,
            journalCount: journalInserts.length
        }, { status: 201 });

    } catch (err) {
        return NextResponse.json({
            error: "Failed to create player",
            detail: err.message
        }, { status: 500 });
    }
}
