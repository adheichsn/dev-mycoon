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

        filters.push(`JSON_EXTRACT(COALESCE(p.scenario_json, JSON_OBJECT()), '$.summary.any_non_pretest_finished') IN (true, 1)`);

        const whereSql = filters.length ? "WHERE " + filters.join(" AND ") : "";
        const sql = `
      SELECT
        COALESCE(p.event_tag,'') AS event_tag,
        COALESCE(p.elearning_id,'') AS elearning_id,
        COALESCE(p.elearning_type,'') AS elearning_type,
        p.attempt_no, p.status, p.created_at, p.last_update,
        u.email AS user_email, u.name AS user_name,
        p.last_score,
        p.prospecting_and_profiling_score, p.rapport_score, p.probing_score, p.solution_score, p.objection_and_closing_score
      FROM players p
      JOIN users u ON u.id = p.user_id
      ${whereSql}
      ORDER BY p.created_at DESC, p.attempt_no DESC
    `;

        const [rows] = await db.query(sql, params);

        const header = [
            "event_tag", "elearning_id", "elearning_type",
            "attempt_no", "status", "created_at", "last_update",
            "user_email", "user_name",
            "last_score",
            "prospecting_and_profiling_score", "rapport_score", "probing_score", "solution_score", "objection_and_closing_score"
        ];
        const out = [header.join(",")];
        for (const r of rows) {
            out.push([
                r.event_tag,
                r.elearning_id,
                r.elearning_type,
                r.attempt_no,
                r.status,
                r.created_at?.toISOString?.() || r.created_at,
                r.last_update?.toISOString?.() || r.last_update,
                r.user_email,
                JSON.stringify(r.user_name || ""),
                r.last_score ?? "",
                r.prospecting_and_profiling_score ?? "",
                r.rapport_score ?? "",
                r.probing_score ?? "",
                r.solution_score ?? "",
                r.objection_and_closing_score ?? ""
            ].join(","));
        }

        return new NextResponse(out.join("\n"), {
            status: 200,
            headers: {
                "Content-Type": "text/csv",
                "Content-Disposition": `attachment; filename="event-report-${eventTag || "all"}.csv"`
            }
        });
    } catch (e) {
        console.error("GET /api/admin/event-report.csv error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
