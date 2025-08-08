import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Mapping nama stage ke kolom skor
const STAGE_COLUMN_MAP = {
    prospecting_and_profiling: "prospecting_and_profiling_score",
    rapport: "rapport_score",
    probing: "probing_score",
    solution: "solution_score",
    objection_and_closing: "objection_and_closing_score",
};

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const timeRange = (searchParams.get("timeRange") || "all").toLowerCase(); // "day" | "week" | "month" | "all"
        const stageParam = (searchParams.get("stage") || "all").toLowerCase();    // "all" | keys of STAGE_COLUMN_MAP

        // Tentukan kolom skor yang dipakai
        const isAllStage = stageParam === "all";
        const scoreCol = isAllStage
            ? "(p.prospecting_and_profiling_score + p.rapport_score + p.probing_score + p.solution_score + p.objection_and_closing_score)" // Menjumlahkan seluruh skor
            : STAGE_COLUMN_MAP[stageParam];

        if (!isAllStage && !scoreCol) {
            return NextResponse.json(
                { error: "Invalid stage. Gunakan salah satu: all, " + Object.keys(STAGE_COLUMN_MAP).join(", ") },
                { status: 400 }
            );
        }

        // Bangun WHERE clause dinamis
        const whereParts = [];
        const values = [];

        // Filter waktu
        if (timeRange !== "all") {
            const now = new Date();
            let fromDate = new Date(now); // clone

            if (timeRange === "day") {
                fromDate.setDate(fromDate.getDate() - 1);
            } else if (timeRange === "week") {
                fromDate.setDate(fromDate.getDate() - 7);
            } else if (timeRange === "month") {
                fromDate.setMonth(fromDate.getMonth() - 1);
            } else {
                return NextResponse.json(
                    { error: "Invalid timeRange. Gunakan: day | week | month | all" },
                    { status: 400 }
                );
            }

            // MySQL DATETIME format
            const mysqlFrom = fromDate.toISOString().slice(0, 19).replace("T", " ");
            whereParts.push("p.created_at >= ?");
            values.push(mysqlFrom);
        }

        // Optional: hindari user dengan semua skor 0
        whereParts.push(`(${scoreCol}) > 0`);

        const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

        // SELECT & GROUP BY
        // - Agregasi SUM per user
        // - MIN(start_time) buat info kapan pertama main (dan tie-breaker)
        const selectScoreExpr = `SUM(${scoreCol}) AS totalScore`;

        const sql = `
      SELECT
        p.user_id AS userId,
        u.name,
        MIN(p.start_time) AS firstPlayAt,
        ${selectScoreExpr}
      FROM players p
      JOIN users u ON u.id = p.user_id
      ${whereSql}
      GROUP BY p.user_id, u.name
      ORDER BY totalScore DESC, firstPlayAt ASC
    `;

        const [rows] = await db.query(sql, values);
        return NextResponse.json(rows);
    } catch (error) {
        console.error("Error fetching leaderboard:", error);
        return NextResponse.json(
            { error: "Failed to fetch leaderboard data" },
            { status: 500 }
        );
    }
}
