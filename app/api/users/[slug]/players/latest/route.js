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

function classify(score) {
    if (score >= 16) return "gold";
    if (score >= 12) return "silver";
    if (score >= 8) return "bronze";
    return null;
}

function getFinalBadge({gold, silver}) {
    if (gold === 5) return "Consultative Master";
    if (gold >= 3 && gold <= 4) return "Strategic Challenger";
    if ((gold >= 1 && gold <= 2) || silver >= 3) return "Engaged Collaborator";
    if (gold < 1 && silver < 3) return "Learning Advocate";
    return "Learning Advocate";
}

export async function GET(_, props) {
    const params = await props.params;
    const userId = await resolveUserId(params.slug);

    if (!userId) {
        return NextResponse.json({error: "Unauthorized"}, {status: 401});
    }
    const payload = await resolveParameter(params.slug);

    try {
        let statement = 'SELECT id FROM players WHERE user_id = ?';
        let paramStatement = [userId];
        if ('event_tag' in payload) {
            statement += ' AND event_tag = ?'
            paramStatement.push(payload.event_tag)
        }
        if ('elearning_id' in payload) {
            statement += ' AND elearning_id = ?'
            paramStatement.push(payload.elearning_id)
        }
        if ('elearning_type' in payload) {
            statement += ' AND elearning_type = ?'
            paramStatement.push(payload.elearning_type)
        }
        statement += ' ORDER BY created_at DESC LIMIT 1'
        const [latestPlayer] = await db.execute(statement, paramStatement);
        console.log(latestPlayer)

        if (!latestPlayer.length) {
            const [userRow] = await db.execute(`
                SELECT u.name AS user_name, u.gender, d.name AS division, w.name AS witel
                FROM users u
                         LEFT JOIN divisions d ON u.division_id = d.id
                         LEFT JOIN witels w ON u.witel_id = w.id
                WHERE u.id = ?
            `, [userId]);

            const user = userRow[0];

            return NextResponse.json({
                user: {
                    name: user?.user_name ?? null,
                    gender: user?.gender ?? "none",
                    division: user?.division ?? null,
                    witel: user?.witel ?? null,
                },
                player: {
                    id: 0,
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

        const [rows] = await db.execute(`
            SELECT p.id   AS player_id,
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
                   u.gender,
                   d.name AS division,
                   w.name AS witel
            FROM players p
                     JOIN users u ON p.user_id = u.id
                     LEFT JOIN divisions d ON u.division_id = d.id
                     LEFT JOIN witels w ON u.witel_id = w.id
            WHERE p.id = ?
        `, [playerId]);

        const row = rows[0];

        const [journals] = await db.execute(`
            SELECT game_stage, content, created_at
            FROM player_journals
            WHERE player_id = ?
            ORDER BY created_at ASC
        `, [playerId]);

        let scenarioData = null;
        try {
            scenarioData = typeof row.scenario_json === "string"
                ? JSON.parse(row.scenario_json)
                : row.scenario_json;
        } catch {
        }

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
            evaluatedBadge: getFinalBadge({gold, silver, bronze}),
            medalStats: {gold, silver, bronze}
        };

        return NextResponse.json({
            user: {
                name: row.user_name,
                gender: row.gender ?? "none",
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
        }, {status: 500});
    }
}
