import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// Fungsi untuk resolve slug (userId atau token)
async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) return slug;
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
        console.error("GET players error:", err);
        return NextResponse.json({ error: "Failed to load player progress" }, { status: 500 });
    }
}

export async function POST(req, props) {
    const params = await props.params;
    const userId = await resolveUserId(params.slug);
    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
        game_stage_progress,
        target_company_selected,
        ivca_company_result,
        prospecting_and_profiling_score = 0,
        rapport_score = 0,
        probing_score = 0,
        solution_score = 0,
        objection_and_closing_score = 0
    } = await req.json();

    try {
        const [result] = await db.execute(`
            INSERT INTO players (
                user_id, game_stage_progress, target_company_selected,
                ivca_company_result, prospecting_and_profiling_score,
                rapport_score, probing_score, solution_score,
                objection_and_closing_score
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            userId,
            game_stage_progress || null,
            target_company_selected || null,
            ivca_company_result || null,
            prospecting_and_profiling_score,
            rapport_score,
            probing_score,
            solution_score,
            objection_and_closing_score
        ]);

        return NextResponse.json({
            message: "Player created",
            playerId: result.insertId
        }, { status: 201 });
    } catch (err) {
        console.error("POST players error:", err);
        return NextResponse.json({ error: "Failed to create player" }, { status: 500 });
    }
}
