import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// Fungsi untuk resolve slug (userId atau token)
async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) return parseInt(slug, 10);
    try {
        const { payload } = await jwtVerify(
            slug,
            new TextEncoder().encode(SECRET)
        );
        return payload?.id ?? null;
    } catch {
        return null;
    }
}

export async function GET(_, props) {
    const params = await props.params;
    const userId = await resolveUserId(params.slug);
    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const [players] = await db.execute(`
        SELECT 
        id, game_stage_progress, target_company_selected, ivca_company_result,
        prospecting_and_profiling_score, rapport_score, probing_score,
        solution_score, objection_and_closing_score, scenario_json, created_at
        FROM players
        WHERE user_id = ?
        ORDER BY created_at DESC
        `, [userId]);

        const enrichedPlayers = [];

        for (const player of players) {
            const [journals] = await db.execute(`
        SELECT game_stage, content, created_at
        FROM player_journals
        WHERE player_id = ?
        ORDER BY created_at ASC
        `, [player.id]);

            let scenarioData = null;
            try {
                scenarioData = player.scenario_json ? JSON.parse(player.scenario_json) : null;
            } catch (jsonErr) {
                console.warn("Failed to parse scenario_json for player", player.id, jsonErr);
            }

            enrichedPlayers.push({
                ...player,
                scenarioData,
                journalDatas: journals
            });
        }

        return NextResponse.json(enrichedPlayers);
    } catch (err) {
        console.error("GET players error:", err);
        return NextResponse.json({ error: "Failed to load player data" }, { status: 500 });
    }
}

export async function POST(req, props) {
    const params = await props.params;
    const userId = await resolveUserId(params.slug);
    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const reqBody = await req.json();

    const gameStageProgress = reqBody.gameStageProgress || null;
    const targetCompanySelected = reqBody.targetCompanySelected || null;
    const ivcaCompanyResult = reqBody.ivcaCompanyResult || null;
    const scenarioData = reqBody.scenarioData || null;
    const journalDatas = Array.isArray(reqBody.journalDatas) ? reqBody.journalDatas : [];

    const parseScore = (value) => {
        const number = Number(value);
        return isNaN(number) ? 0 : number;
    };

    const prospectingAndProfilingScore = parseScore(reqBody.prospectingAndProfilingScore);
    const rapportScore = parseScore(reqBody.rapportScore);
    const probingScore = parseScore(reqBody.probingScore);
    const solutionScore = parseScore(reqBody.solutionScore);
    const objectionAndClosingScore = parseScore(reqBody.objectionAndClosingScore);

    try {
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
            prospectingAndProfilingScore,
            rapportScore,
            probingScore,
            solutionScore,
            objectionAndClosingScore,
            scenarioData ? JSON.stringify(scenarioData) : null
        ]);

        const playerId = result.insertId;

        // Simpan player journals
        for (const journal of journalDatas) {
            if (journal?.gameStage && journal?.content) {
                await db.execute(`
                INSERT INTO player_journals (player_id, game_stage, content)
                VALUES (?, ?, ?)
                `, [playerId, journal.gameStage, journal.content]);
            }
        }

        // Simpan data skenario ke tabel scenes, dialogues, decisions, decision_options
        if (scenarioData?.sceneScenarioDataRoots?.length) {
            for (const scene of scenarioData.sceneScenarioDataRoots) {
                const [sceneResult] = await db.execute(`
                INSERT INTO scenes (scene_identity, stage, scene_progress, introduction_story, knowledge_gain, agent_ai_hint)
                VALUES (?, ?, ?, ?, ?, ?)
                `, [
                    scene.sceneIdentity,
                    scene.stage,
                    scene.sceneProgress,
                    scene.introductionStory,
                    scene.knowledgeGain || null,
                    scene.agentAIHint || null
                ]);

                const sceneId = sceneResult.insertId;

                for (const dialogue of scene.dialogueData || []) {
                    await db.execute(`
                    INSERT INTO dialogues (scene_id, speaker_name, narration_text)
                    VALUES (?, ?, ?)
                    `, [
                        sceneId,
                        dialogue.speakerName,
                        dialogue.narationText
                    ]);
                }

                if (scene.decisionData) {
                    const [decisionResult] = await db.execute(`
                    INSERT INTO decisions (scene_id, question)
                    VALUES (?, ?)
                    `, [sceneId, scene.decisionData.question]);

                    const decisionId = decisionResult.insertId;

                    for (const option of scene.decisionData.optionDatas || []) {
                        await db.execute(`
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

        return NextResponse.json({
            message: "Player created successfully with scenario data",
            playerId,
            journalCount: journalDatas.length
        }, { status: 201 });

    } catch (err) {
        console.error("❌ POST players error:", err);
        return NextResponse.json({ error: "Failed to create player" }, { status: 500 });
    }
}