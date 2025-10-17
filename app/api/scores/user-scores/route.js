import { db } from "@/lib/db";
import jwt from "jsonwebtoken";

export const dynamic = "force-dynamic";

export async function GET(req) {
    const url = new URL(req.url);
    const userId = Number(url.searchParams.get("userId"));
    const mdlUid =
        url.searchParams.get("mydigilearnUserId") ||
        url.searchParams.get("mydigilearn-user-id");

    if (!userId && !mdlUid) {
        return Response.json(
            { ok: false, message: "Missing userId or mydigilearnUserId" },
            { status: 400 }
        );
    }

    // optional bearer auth
    const authHeader = req.headers.get("authorization") || "";
    if (authHeader.startsWith("Bearer ")) {
        const token = authHeader.split(" ")[1];
        try {
            jwt.verify(token, process.env.NEXTAUTH_SECRET);
        } catch (e) {
            return Response.json({ ok: false, message: "Invalid token" }, { status: 401 });
        }
    }

    const conn = await db.getConnection();
    try {
        const [userRows] = await conn.query(
            `
      SELECT id, name, email, mydigilearn_user_id AS mdlUserId
      FROM users
      WHERE ${userId ? "id = ?" : "mydigilearn_user_id = ?"}
      LIMIT 1
      `,
            [userId || mdlUid]
        );
        const user = userRows?.[0];
        if (!user) {
            return Response.json({ ok: false, message: "User not found" }, { status: 404 });
        }

        const [rows] = await conn.query(
            `
  SELECT
    p.id                AS playerId,
    p.event_tag         AS eventTag,
    p.elearning_id      AS elearningId,
    p.elearning_type    AS elearningType,
    p.game_stage_progress AS stageProgress,
    p.last_stage        AS lastStage,
    p.last_score        AS lastScore,
    p.created_at        AS createdAt,
    p.last_update       AS lastUpdate,
    COALESCE(p.prospecting_and_profiling_score,0) AS prospectingScore,
    COALESCE(p.rapport_score,0) AS rapportScore,
    COALESCE(p.probing_score,0) AS probingScore,
    COALESCE(p.solution_score,0) AS solutionScore,
    COALESCE(p.objection_and_closing_score,0) AS objectionScore,
    (
      COALESCE(p.prospecting_and_profiling_score,0)
      + COALESCE(p.rapport_score,0)
      + COALESCE(p.probing_score,0)
      + COALESCE(p.solution_score,0)
      + COALESCE(p.objection_and_closing_score,0)
    ) AS totalComponentScore,
    JSON_EXTRACT(p.scenario_json, '$.stages.pretest.finished') AS pretestFinished,
    JSON_EXTRACT(p.scenario_json, '$.stages.simulation.finished') AS simulationFinished,
    JSON_EXTRACT(p.scenario_json, '$.stages.posttest.finished') AS posttestFinished,
    JSON_EXTRACT(p.scenario_json, '$.summary.any_non_pretest_finished') AS nonPretestFlag
  FROM players p
  WHERE ${userId ? "p.user_id = ?" : "p.mdl_user_id = ?"}
  ORDER BY p.last_update DESC
  `,
            [userId || mdlUid]
        );

        return Response.json({
            ok: true,
            user,
            total: rows.length,
            data: rows,
        });
    } catch (e) {
        console.error("GET /api/scores/user-scores error:", e);
        return Response.json({ ok: false, message: "Internal error" }, { status: 500 });
    } finally {
        conn.release();
    }
}
