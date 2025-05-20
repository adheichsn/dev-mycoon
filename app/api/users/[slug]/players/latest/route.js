import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// Convert slug to user ID
async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) return parseInt(slug, 10);
    try {
        const { payload } = await jwtVerify(slug, new TextEncoder().encode(SECRET));
        return payload?.id ?? null;
    } catch {
        return null;
    }
}

// Medal classification
function classify(score) {
    if (score >= 16) return "gold";
    if (score >= 12) return "silver";
    if (score >= 8) return "bronze";
    return null;
}

// Final badge logic
function getFinalBadge({ gold, silver, bronze }) {
    if (gold === 5) return "Consultative Master";
    if (gold >= 3) return "Strategic Challenger";
    if (gold > 0 || silver >= 3) return "Engaged Collaborator";
    if (bronze >= 3 || (gold + silver + bronze === 0)) return "Learning Advocate";
    return "Learning Advocate";
}

// GET latest player and evaluate badge from scores
export async function GET(_, { params }) {
    const userId = await resolveUserId(params.slug);
    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        // Step 1: Get latest player ID
        const [latestPlayer] = await db.execute(`
            SELECT id
            FROM players
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT 1
        `, [userId]);

        if (!latestPlayer.length) {
            // Jika tidak ada data player, kembalikan template data default
            const [userRow] = await db.execute(`
        SELECT u.name AS user_name, d.name AS division, w.name AS witel
        FROM users u
        LEFT JOIN divisions d ON u.division_id = d.id
        LEFT JOIN witels w ON u.witel_id = w.id
        WHERE u.id = ?
    `, [userId]);

            const user = userRow[0];

            return NextResponse.json({
                user: {
                    name: user?.user_name ?? null,
                    division: user?.division ?? null,
                    witel: user?.witel ?? null,
                },
                player: {
                    id: null,
                    gameStageProgress: "None",
                    targetCompanySelected: null,
                    ivcaCompanyResult: null,
                    prospectingAndProfilingScore: 0,
                    rapportScore: 0,
                    probingScore: 0,
                    solutionScore: 0,
                    objectionAndClosingScore: 0,
                    createdAt: null,
                    scenarioData: null,
                    journalDatas: [],
                    badgeEvaluation: {
                        evaluatedBadge: "",
                        medalStats: {
                            gold: 0,
                            silver: 0,
                            bronze: 0
                        }
                    }
                }
            });
        }

        const playerId = latestPlayer[0].id;

        // Step 2: Get player + user info
        const [rows] = await db.execute(`
            SELECT 
                p.id AS player_id,
                p.game_stage_progress,
                p.target_company_selected,
                p.ivca_company_result,
                p.prospecting_and_profiling_score,
                p.rapport_score,
                p.probing_score,
                p.solution_score,
                p.objection_and_closing_score,
                p.scenario_json,
                p.created_at,
                u.name AS user_name,
                d.name AS division,
                w.name AS witel
            FROM players p
            JOIN users u ON p.user_id = u.id
            LEFT JOIN divisions d ON u.division_id = d.id
            LEFT JOIN witels w ON u.witel_id = w.id
            WHERE p.id = ?
        `, [playerId]);

        const row = rows[0];

        // Step 3: Get journals
        const [journals] = await db.execute(`
            SELECT game_stage, content, created_at
            FROM player_journals
            WHERE player_id = ?
            ORDER BY created_at ASC
        `, [playerId]);

        // Step 4: Parse scenario_json (for info only)
        let scenarioData = null;
        try {
            scenarioData = typeof row.scenario_json === "string"
                ? JSON.parse(row.scenario_json)
                : row.scenario_json;
        } catch { }

        // Step 5: Calculate badge from 5 main scores
        const mainScores = [
            row.prospecting_and_profiling_score,
            row.rapport_score,
            row.probing_score,
            row.solution_score,
            row.objection_and_closing_score
        ];

        let gold = 0, silver = 0, bronze = 0;
        for (const score of mainScores) {
            const type = classify(score);
            if (type === "gold") gold++;
            else if (type === "silver") silver++;
            else if (type === "bronze") bronze++;
        }

        const badgeResult = {
            evaluatedBadge: getFinalBadge({ gold, silver, bronze }),
            medalStats: { gold, silver, bronze }
        };

        // Step 6: Return response
        return NextResponse.json({
            user: {
                name: row.user_name,
                division: row.division,
                witel: row.witel,
            },
            player: {
                id: row.player_id,
                gameStageProgress: row.game_stage_progress,
                targetCompanySelected: row.target_company_selected,
                ivcaCompanyResult: row.ivca_company_result,
                prospectingAndProfilingScore: row.prospecting_and_profiling_score,
                rapportScore: row.rapport_score,
                probingScore: row.probing_score,
                solutionScore: row.solution_score,
                objectionAndClosingScore: row.objection_and_closing_score,
                createdAt: row.created_at,
                scenarioData,
                journalDatas: journals,
                badgeEvaluation: badgeResult
            }
        });

    } catch (err) {
        return NextResponse.json({
            error: "Failed to load latest player data",
            detail: err.message
        }, { status: 500 });
    }
}
