import { NextResponse } from "next/server";
import { db } from "@/lib/db";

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

        const isAllStage = stageParam === "all";
        // Skor untuk SATU game (row) — bukan agregasi semua permainan
        const perRowScoreExpr = isAllStage
            ? "(p.prospecting_and_profiling_score + p.rapport_score + p.probing_score + p.solution_score + p.objection_and_closing_score)"
            : STAGE_COLUMN_MAP[stageParam];

        if (!isAllStage && !perRowScoreExpr) {
            return NextResponse.json(
                { error: "Invalid stage. Gunakan salah satu: all, " + Object.keys(STAGE_COLUMN_MAP).join(", ") },
                { status: 400 }
            );
        }

        // Bangun WHERE dinamis
        const whereParts = [];
        const values = [];

        if (timeRange !== "all") {
            const now = new Date();
            let fromDate = new Date(now);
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
            const mysqlFrom = fromDate.toISOString().slice(0, 19).replace("T", " ");
            whereParts.push("p.created_at >= ?");
            values.push(mysqlFrom);
        }

        // Hindari semua skor 0
        whereParts.push(`(${perRowScoreExpr}) > 0`);

        const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

        // --- LEADERBOARD PER-GAME (BEST RUN PER USER) ---
        const sql = `
        WITH per_game AS (
        SELECT
          p.user_id,
          u.name,
          p.start_time,
          ${perRowScoreExpr} AS gameScore
        FROM players p
        JOIN users u ON u.id = p.user_id
        ${whereSql}
      ),
      best AS (
        SELECT user_id, MAX(gameScore) AS bestScore
        FROM per_game
        GROUP BY user_id
      )
      SELECT
        pg.user_id AS userId,
        pg.name,
        b.bestScore AS totalScore,
        MIN(pg.start_time) AS firstPlayAt
      FROM per_game pg
      JOIN best b
        ON b.user_id = pg.user_id
       AND pg.gameScore = b.bestScore
      GROUP BY pg.user_id, pg.name, b.bestScore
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
