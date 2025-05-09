import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function GET(req, props) {
    const params = await props.params;
    const { id: userId } = params;

    try {
        const [rows] = await db.execute(`
            SELECT 
                id, game_stage_progress, target_company_selected, ivca_company_result,
                prospecting_and_profiling_score, rapport_score, probing_score,
                solution_score, objection_and_closing_score, created_at
            FROM players
            WHERE user_id = ?
            ORDER BY created_at DESC
        `, [userId]);

        return NextResponse.json(rows);
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: "Failed to load player progress" }, { status: 500 });
    }
}
