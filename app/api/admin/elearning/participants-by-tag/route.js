import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const externalRole = searchParams.get("externalRole") || null;
    const elearnType = searchParams.get("elearnType") || null;
    const eventTag = searchParams.get("eventTag") || null;
    const elearnId = searchParams.get("elearnId") || null;
    const q = searchParams.get("q") || null;

    const agg = (searchParams.get("agg") || "latest").toLowerCase();
    const baseOnly = searchParams.get("baseOnly") === "1";

    let fromSql;
    if (agg === "best") {
        const whereBest = [];
        const paramsBest = [];
        if (eventTag) { whereBest.push("event_tag LIKE ?"); paramsBest.push(`${eventTag}%`); }
        if (elearnId) { whereBest.push("elearning_id = ?"); paramsBest.push(elearnId); }
        if (baseOnly) { whereBest.push("event_tag NOT LIKE '%:%'"); }
        const whereBestSql = whereBest.length ? `WHERE ${whereBest.join(" AND ")}` : "";

        fromSql = {
            sql: `
        (
          SELECT user_id, event_tag, elearning_id, elearning_type, external_role,
                 MAX(score) AS score, MAX(created_at) AS created_at
          FROM elearning_events
          ${whereBestSql}
          GROUP BY user_id, event_tag, elearning_id, elearning_type, external_role
        ) les
      `,
            params: paramsBest,
        };
    } else {
        const whereLatest = [];
        const paramsLatest = [];
        if (eventTag) { whereLatest.push("event_tag LIKE ?"); paramsLatest.push(`${eventTag}%`); }
        if (elearnId) { whereLatest.push("elearning_id = ?"); paramsLatest.push(elearnId); }
        if (baseOnly) { whereLatest.push("event_tag NOT LIKE '%:%'"); }
        const whereLatestSql = whereLatest.length ? `WHERE ${whereLatest.join(" AND ")}` : "";

        fromSql = {
            sql: `(SELECT * FROM user_elearning_latest_scores ${whereLatestSql}) les`,
            params: paramsLatest,
        };
    }

    const where = [];
    const params = [];

    if (externalRole) { where.push("les.external_role = ?"); params.push(externalRole); }
    if (elearnType) { where.push("les.elearning_type = ?"); params.push(elearnType); }
    if (q) { where.push("(u.name LIKE ? OR u.email LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await db.query(
        `
      SELECT
        u.id AS user_id,
        u.name,
        u.email,
        u.role AS app_role,
        les.external_role,
        les.elearning_id,
        les.elearning_type,
        les.event_tag,
        les.score,
        les.created_at AS last_seen
      FROM ${fromSql.sql}
      JOIN users u ON u.id = les.user_id
      ${whereSql}
      ORDER BY les.created_at DESC
      LIMIT 1000
    `,
        [...(fromSql.params || []), ...params]
    );

    return NextResponse.json({ data: rows });
}
