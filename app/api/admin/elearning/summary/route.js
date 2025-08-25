import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);

    const externalRole = searchParams.get("externalRole") || null;
    const elearnType   = searchParams.get("elearnType")   || null;
    const eventTag     = searchParams.get("eventTag")     || null;
    const elearnId     = searchParams.get("elearnId")     || null;
    const baseOnly     = searchParams.get("baseOnly") === "1";
    const agg          = (searchParams.get("agg") || "latest").toLowerCase() === "best" ? "best" : "latest";

    // Tentukan sumber data (FROM ...) dgn parameter yang sama seperti participants-by-tag
    let fromSql;
    if (agg === "best") {
      const whereBest = [];
      const paramsBest = [];

      if (eventTag) { whereBest.push("event_tag LIKE ?"); paramsBest.push(`${eventTag}%`); }
      if (elearnId) { whereBest.push("elearning_id = ?"); paramsBest.push(String(elearnId)); }
      if (baseOnly) { whereBest.push("event_tag NOT LIKE '%:%'"); }

      const whereBestSql = whereBest.length ? `WHERE ${whereBest.join(" AND ")}` : "";

      // best → kumpulkan score terbaik per (user_id,event_tag,elearning_id,elearning_type,external_role)
      fromSql = {
        sql: `
          (
            SELECT
              user_id, event_tag, elearning_id, elearning_type, external_role,
              MAX(score) AS score, MAX(created_at) AS created_at
            FROM elearning_events
            ${whereBestSql}
            GROUP BY user_id, event_tag, elearning_id, elearning_type, external_role
          ) les
        `,
        params: paramsBest,
      };
    } else {
      // latest → ambil dari view user_elearning_latest_scores
      const whereLatest = [];
      const paramsLatest = [];

      if (eventTag) { whereLatest.push("event_tag LIKE ?"); paramsLatest.push(`${eventTag}%`); }
      if (elearnId) { whereLatest.push("elearning_id = ?"); paramsLatest.push(String(elearnId)); }
      if (baseOnly) { whereLatest.push("event_tag NOT LIKE '%:%'"); }

      const whereLatestSql = whereLatest.length ? `WHERE ${whereLatest.join(" AND ")}` : "";

      fromSql = {
        sql: `(SELECT * FROM user_elearning_latest_scores ${whereLatestSql}) les`,
        params: paramsLatest,
      };
    }

    // Filter lanjutan yang diaplikasikan setelah subquery `les` (selaras dengan participants-by-tag)
    const where = [];
    const params = [];

    if (externalRole) { where.push("les.external_role = ?"); params.push(externalRole); }
    if (elearnType)   { where.push("les.elearning_type = ?"); params.push(elearnType); }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    // === Ringkasan 1: by external_role ===
    const [byRole] = await db.query(
      `
        SELECT
          COALESCE(NULLIF(TRIM(les.external_role), ''), '(none)') AS label,
          COUNT(*) AS total
        FROM ${fromSql.sql}
        ${whereSql}
        GROUP BY COALESCE(NULLIF(TRIM(les.external_role), ''), '(none)')
        ORDER BY total DESC
        LIMIT 50
      `,
      [...(fromSql.params || []), ...params]
    );

    // === Ringkasan 2: by elearning_type ===
    const [byType] = await db.query(
      `
        SELECT
          COALESCE(NULLIF(TRIM(les.elearning_type), ''), '(none)') AS label,
          COUNT(*) AS total
        FROM ${fromSql.sql}
        ${whereSql}
        GROUP BY COALESCE(NULLIF(TRIM(les.elearning_type), ''), '(none)')
        ORDER BY total DESC
        LIMIT 50
      `,
      [...(fromSql.params || []), ...params]
    );

    const [byTag] = await db.query(
      `
        SELECT
          CASE
            WHEN les.event_tag IS NULL OR TRIM(les.event_tag) = '' THEN '(none)'
            WHEN LOCATE(':', les.event_tag) > 0 THEN SUBSTRING_INDEX(les.event_tag, ':', 1)
            ELSE les.event_tag
          END AS label,
          COUNT(*) AS total
        FROM ${fromSql.sql}
        ${whereSql}
        GROUP BY
          CASE
            WHEN les.event_tag IS NULL OR TRIM(les.event_tag) = '' THEN '(none)'
            WHEN LOCATE(':', les.event_tag) > 0 THEN SUBSTRING_INDEX(les.event_tag, ':', 1)
            ELSE les.event_tag
          END
        ORDER BY total DESC
        LIMIT 10
      `,
      [...(fromSql.params || []), ...params]
    );

    return NextResponse.json(
      { byRole, byType, byTag },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    console.error("summary GET error:", e);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
