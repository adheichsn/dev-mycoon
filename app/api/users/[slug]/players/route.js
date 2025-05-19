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

export async function GET(_, { params }) {
    const userId = await resolveUserId(params.slug);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const [players] = await db.execute(`
            SELECT * FROM players
            WHERE user_id = ?
            ORDER BY created_at DESC
        `, [userId]);

        const enriched = [];

        for (const player of players) {
            const [journals] = await db.execute(`
                SELECT game_stage, content, created_at
                FROM player_journals
                WHERE player_id = ?
                ORDER BY created_at ASC
            `, [player.id]);

            let scenarioData = null;
            try {
                scenarioData = typeof player.scenario_json === "string"
                    ? JSON.parse(player.scenario_json)
                    : player.scenario_json;
            } catch (err) {
                console.warn("Failed to parse scenario_json:", err.message);
            }

            enriched.push({
                ...player,
                scenarioData,
                journalDatas: journals
            });
        }

        return NextResponse.json(enriched);
    } catch (err) {
        return NextResponse.json({ error: "Failed to load player data", detail: err.message }, { status: 500 });
    }
}

export async function POST(req, { params }) {
    const userId = await resolveUserId(params.slug);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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
        const [result] = await db.execute(`
            INSERT INTO players (
                user_id, game_stage_progress, target_company_selected,
                ivca_company_result, prospecting_and_profiling_score,
                rapport_score, probing_score, solution_score,
                objection_and_closing_score, scenario_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            userId, gameStageProgress, targetCompanySelected, ivcaCompanyResult,
            parseScore(prospectingAndProfilingScore),
            parseScore(rapportScore),
            parseScore(probingScore),
            parseScore(solutionScore),
            parseScore(objectionAndClosingScore),
            scenarioData ? JSON.stringify(scenarioData) : null
        ]);

        const playerId = result.insertId;

        const journalInserts = journalDatas
            .filter(j => j?.gameStage && j?.content)
            .map(j => [playerId, j.gameStage, j.content]);

        if (journalInserts.length) {
            await db.query(`
                INSERT INTO player_journals (player_id, game_stage, content)
                VALUES ?
            `, [journalInserts]);
        }

        // Optional: Simpan skenario jika tersedia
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

                const [idRow] = await db.execute(`SELECT id FROM scenes WHERE scene_identity = ?`, [scene.sceneIdentity]);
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
                        INSERT INTO decisions (scene_id, question) VALUES (?, ?)
                    `, [sceneId, scene.decisionData.question]);

                    const decisionId = dResult.insertId;

                    for (const o of scene.decisionData.optionDatas || []) {
                        await db.execute(`
                            INSERT INTO decision_options (decision_id, option_text, score, next_scene_identity)
                            VALUES (?, ?, ?, ?)
                        `, [decisionId, o.optionText, o.score, o.nextSceneIdentity]);
                    }
                }
            }
        }

        return NextResponse.json({
            message: "Player created successfully",
            playerId,
            journalCount: journalInserts.length
        }, { status: 201 });

    } catch (err) {
        return NextResponse.json({ error: "Failed to create player", detail: err.message }, { status: 500 });
    }
}
