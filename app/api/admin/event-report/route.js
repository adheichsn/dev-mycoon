import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

export async function GET(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token || token.role !== "admin") {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const { searchParams } = new URL(req.url);
        const eventTag = searchParams.get("event-tag");
        const elearningId = searchParams.get("elearning-id");
        const elearningType = searchParams.get("elearning-type") || "";
        const attempt = searchParams.get("attempt");

        const filters = [];
        const params = [];
        if (eventTag) { filters.push("COALESCE(p.event_tag,'') = ?"); params.push(eventTag); }
        if (elearningId) { filters.push("COALESCE(p.elearning_id,'') = ?"); params.push(elearningId); }
        if (elearningType) { filters.push("COALESCE(p.elearning_type,'') = ?"); params.push(elearningType); }
        if (attempt) { filters.push("p.attempt_no = ?"); params.push(Number(attempt)); }

        // exclude attempt yang hanya pretest
        filters.push(`JSON_EXTRACT(COALESCE(p.scenario_json, JSON_OBJECT()), '$.summary.any_non_pretest_finished') IN (true, 1)`);

        const whereSql = filters.length ? "WHERE " + filters.join(" AND ") : "";

        const sql = `
      SELECT
        p.id AS player_id,
        p.user_id,
        u.name, u.email,
        p.mdl_user_id,
        p.event_tag, p.elearning_id, p.elearning_type,
        p.attempt_no, p.status, p.created_at, p.last_update,
        p.game_stage_progress, p.last_stage, p.last_score,
        p.prospecting_and_profiling_score, p.rapport_score, p.probing_score, p.solution_score, p.objection_and_closing_score,
        p.scenario_json
      FROM players p
      JOIN users u ON u.id = p.user_id
      ${whereSql}
      ORDER BY p.created_at DESC, p.attempt_no DESC
    `;

        const [rows] = await db.query(sql, params);
        return NextResponse.json(rows);
    } catch (e) {
        console.error("GET /api/admin/event-report error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
