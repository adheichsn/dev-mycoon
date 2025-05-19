import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// elper untuk slug -> userId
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
    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        // STEP 1: Ambil ID player terbaru
        const [latestPlayer] = await db.execute(`
            SELECT id
            FROM players
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT 1
        `, [userId]);

        if (!latestPlayer.length) {
            return NextResponse.json({ message: "No player data found" }, { status: 404 });
        }

        const playerId = latestPlayer[0].id;

        // STEP 2: Ambil detail player + user + relasi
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

        // STEP 3: Ambil journals
        const [journals] = await db.execute(`
            SELECT game_stage, content, created_at
            FROM player_journals
            WHERE player_id = ?
            ORDER BY created_at ASC
        `, [playerId]);

        // Parse scenario_json
        let scenarioData = null;
        try {
            scenarioData = typeof row.scenario_json === "string"
                ? JSON.parse(row.scenario_json)
                : row.scenario_json;
        } catch (err) {
            console.warn("Failed to parse scenario_json:", err.message);
        }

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
                journalDatas: journals
            }
        });

    } catch (err) {
        console.error("GET latest player error:", err.message);
        return NextResponse.json({
            error: "Failed to load latest player data",
            detail: err.message
        }, { status: 500 });
    }
}