import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);

        const timeRange = (searchParams.get("timeRange") || "all").toLowerCase();
        const stage = (searchParams.get("stage") || "all").toLowerCase();

        let whereClauses = [];
        let params = [];

        if (timeRange === "7d") {
            whereClauses.push("p.created_at >= NOW() - INTERVAL 7 DAY");
        } else if (timeRange === "30d") {
            whereClauses.push("p.created_at >= NOW() - INTERVAL 30 DAY");
        }

        const whereSQL = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

        // mapping stage → kolom score
        const stageColumnMap = {
            all: `
            (p.prospecting_and_profiling_score +
            p.rapport_score +
            p.probing_score +
            p.solution_score +
            p.objection_and_closing_score)
            `,
            prospecting_and_profiling: "p.prospecting_and_profiling_score",
            rapport: "p.rapport_score",
            probing: "p.probing_score",
            solution: "p.solution_score",
            objection_and_closing: "p.objection_and_closing_score",
        };

        const scoreExpr = stageColumnMap[stage] || stageColumnMap["all"];

        const sql = `
        SELECT 
            u.id AS user_id,
            u.name,
            COALESCE(SUM(${scoreExpr}), 0) AS total_score,
            MIN(p.created_at) AS first_played_at,
            MAX(p.created_at) AS last_played_at
        FROM players p
        JOIN users u ON p.user_id = u.id
        ${whereSQL}
        GROUP BY u.id, u.name
        ORDER BY total_score DESC, last_played_at ASC
        LIMIT 100
        `;

        const [rows] = await db.query(sql, params);

        return NextResponse.json({ leaderboard: rows }, { status: 200 });
    } catch (error) {
        console.error("GET /api/leaderboard error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
