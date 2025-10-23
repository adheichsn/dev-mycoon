import { db } from "@/lib/db";
export const dynamic = "force-dynamic";

export async function GET(req, { params }) {
    const userId = Number(params?.userId ?? params?.slug);
    if (!Number.isFinite(userId)) {
        return Response.json({ ok: false, message: "Invalid userId" }, { status: 400 });
    }

    const url = new URL(req.url);
    const eventTag = url.searchParams.get("eventTag") || "";
    const elearningId = String(url.searchParams.get("elearningId") || "");
    const elearningType = url.searchParams.get("elearningType") ?? "";

    if (!eventTag || !elearningId) {
        return Response.json({ ok: false, message: "Missing eventTag/elearningId" }, { status: 400 });
    }

    const conn = await db.getConnection();
    try {
        const [userRows] = await conn.query(
            `SELECT id, name, email FROM users WHERE id = ?`,
            [userId]
        );
        const user = userRows?.[0] || null;

        const [attempts] = await conn.query(
            `
      SELECT
        id,
        mdl_user_id                         AS mdlUserId,
        last_score                          AS lastScore,
        game_stage_progress                 AS gameStageProgress,
        target_company_selected             AS targetCompanySelected,
        ivca_company_result                 AS ivcaCompanyResult,
        prospecting_and_profiling_score     AS prospectingAndProfilingScore,
        rapport_score                       AS rapportScore,
        probing_score                       AS probingScore,
        solution_score                      AS solutionScore,
        objection_and_closing_score         AS objectionAndClosingScore,
        scenario_json                       AS scenarioJson,
        last_stage                          AS lastStage,
        last_update                         AS lastUpdate
      FROM players
      WHERE user_id = ?
        AND COALESCE(event_tag,'') = ?
        AND COALESCE(elearning_id,'') = ?
        AND COALESCE(elearning_type,'') = ?
      ORDER BY last_update DESC, id DESC
      `,
            [userId, eventTag, elearningId, elearningType || ""]
        );

        return Response.json(
            { ok: true, user, eventTag, elearningId, elearningType, attempts },
            { status: 200 }
        );
    } catch (e) {
        console.error("GET /api/scores/[userId] error:", e);
        return Response.json({ ok: false, message: "Internal error" }, { status: 500 });
    } finally {
        conn.release();
    }
}
