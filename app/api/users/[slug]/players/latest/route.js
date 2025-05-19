import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// ✅ Fungsi bantu untuk ekstrak userId dari slug (angka atau token JWT)
async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) {
        console.log("Slug is numeric:", slug);
        return parseInt(slug, 10);
    }

    try {
        const { payload } = await jwtVerify(
            slug,
            new TextEncoder().encode(SECRET)
        );
        console.log("JWT payload resolved:", payload);
        return payload?.id ?? null;
    } catch (err) {
        console.warn("JWT verification failed:", err.message || err);
        return null;
    }
}

// ✅ Handler GET
export async function GET(_request, { params }) {
    const slug = params.slug;
    console.log("👉 Incoming slug:", slug);

    const userId = await resolveUserId(slug);
    if (!userId) {
        console.warn("Unauthorized: Cannot resolve userId from slug:", slug);
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // ✅ Cek apakah user benar-benar ada
    const [userRows] = await db.execute(`SELECT * FROM users WHERE id = ?`, [userId]);
    if (!userRows || userRows.length === 0) {
        console.warn("User ID does not exist:", userId);
        return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    try {
        // ✅ Ambil player terbaru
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
            WHERE p.user_id = ?
            ORDER BY p.created_at DESC
            LIMIT 1
        `, [userId]);

        if (!rows || rows.length === 0) {
            console.warn("❗ No player found for user_id:", userId);
            return NextResponse.json({ message: "No player data found" }, { status: 404 });
        }

        const row = rows[0];

        // ✅ Ambil journals
        const [journals] = await db.execute(`
            SELECT game_stage, content, created_at
            FROM player_journals
            WHERE player_id = ?
            ORDER BY created_at ASC
        `, [row.player_id]);

        // ✅ Parse scenario_json
        let scenarioData = null;
        try {
            scenarioData = row.scenario_json ? JSON.parse(row.scenario_json) : null;
        } catch (err) {
            console.warn("Failed to parse scenario_json:", err.message || err);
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
                journalDatas: journals,
            },
        });
    } catch (err) {
        console.error("GET latest player error:", err.message || err);
        return NextResponse.json({ error: "Failed to load latest player data" }, { status: 500 });
    }
}
