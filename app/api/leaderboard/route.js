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

    const timeRange = (searchParams.get("timeRange") || "all").toLowerCase();
    const stageParam = (searchParams.get("stage") || "all").toLowerCase();
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const isAllStage = stageParam === "all";
    const perRowScoreExpr = isAllStage
      ? "(p.prospecting_and_profiling_score + p.rapport_score + p.probing_score + p.solution_score + p.objection_and_closing_score)"
      : STAGE_COLUMN_MAP[stageParam];

    if (!isAllStage && !perRowScoreExpr) {
      return NextResponse.json(
        {
          error:
            "Invalid stage. Gunakan salah satu: all, " +
            Object.keys(STAGE_COLUMN_MAP).join(", "),
        },
        { status: 400 }
      );
    }

    const whereParts = [];
    const values = [];

    // filter preset (day/week/month)
    if (timeRange !== "all") {
      const now = new Date();
      let fromDate = new Date(now);
      if (timeRange === "day") fromDate.setDate(fromDate.getDate() - 1);
      else if (timeRange === "week") fromDate.setDate(fromDate.getDate() - 7);
      else if (timeRange === "month") fromDate.setMonth(fromDate.getMonth() - 1);

      const mysqlFrom = fromDate.toISOString().slice(0, 19).replace("T", " ");
      whereParts.push("p.created_at >= ?");
      values.push(mysqlFrom);
    }

    // manual date filter
    if (startDate) {
      whereParts.push("p.created_at >= ?");
      values.push(startDate);
    }
    if (endDate) {
      whereParts.push("p.created_at <= ?");
      values.push(endDate);
    }

    // exclude score 0 (untuk stage yg dipilih / total)
    whereParts.push(`(${perRowScoreExpr}) > 0`);
    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

    const sql = `
      WITH per_game AS (
        SELECT
          p.user_id,
          u.name,
          p.created_at AS start_time,
          -- ambil SEMUA kolom skor per stage
          p.prospecting_and_profiling_score,
          p.rapport_score,
          p.probing_score,
          p.solution_score,
          p.objection_and_closing_score,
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
        -- karena bisa saja ada lebih dari 1 game dg skor sama,
        -- kita ambil MIN supaya agregasi valid
        MIN(pg.prospecting_and_profiling_score) AS prospecting_and_profiling,
        MIN(pg.rapport_score) AS rapport,
        MIN(pg.probing_score) AS probing,
        MIN(pg.solution_score) AS solution,
        MIN(pg.objection_and_closing_score) AS objection_and_closing,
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
