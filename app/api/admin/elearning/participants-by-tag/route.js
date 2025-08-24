import { NextResponse } from "next/server";
import { db } from "@/lib/db";

function buildEventFilter(eventTag, elearnId, baseOnly) {
  const cond = [];
  const params = [];
  if (eventTag) { cond.push("event_tag LIKE ?"); params.push(`${eventTag}%`); }
  if (elearnId) { cond.push("elearning_id = ?"); params.push(elearnId); }
  if (baseOnly) { cond.push("event_tag NOT LIKE '%:%'"); }
  const sql = cond.length ? `WHERE ${cond.join(" AND ")}` : "";
  return { sql, params };
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const externalRole = searchParams.get("externalRole") || null;
  const elearnType   = searchParams.get("elearnType")   || null;
  const eventTag     = searchParams.get("eventTag")     || null;
  const elearnId     = searchParams.get("elearnId")     || null;
  const q            = searchParams.get("q")            || null;

  const agg      = (searchParams.get("agg") || "latest").toLowerCase(); // latest | best
  const baseOnly = searchParams.get("baseOnly") === "1";

  let fromSql, fromParams = [];

  if (agg === "best") {
    const bestCond = buildEventFilter(eventTag, elearnId, baseOnly);
    fromSql = `
      (
        SELECT user_id, event_tag, elearning_id, elearning_type, external_role,
        MAX(score) AS score, MAX(created_at) AS created_at
        FROM elearning_events
        ${bestCond.sql}
        GROUP BY user_id, event_tag, elearning_id, elearning_type, external_role
      ) les
    `;
    fromParams = [...bestCond.params];
  } else {
    const baseCond = buildEventFilter(eventTag, elearnId, baseOnly);
    const baseSql  = baseCond.sql;
    const basePar  = baseCond.params;

    // sama dengan baseSql + syarat score IS NOT NULL
    const scoredSql = baseSql ? `${baseSql} AND score IS NOT NULL` : `WHERE score IS NOT NULL`;

    // pick_id = COALESCE(max_id_scored, max_id_any)
    fromSql = `
      (
        SELECT e.*
        FROM elearning_events e
        JOIN (
          SELECT COALESCE(ls.max_id, la.max_id) AS pick_id
          FROM (
            SELECT user_id, elearning_id, event_tag
            FROM elearning_events
            ${baseSql}
            GROUP BY user_id, elearning_id, event_tag
          ) t
          LEFT JOIN (
            SELECT user_id, elearning_id, event_tag, MAX(id) AS max_id
            FROM elearning_events
            ${scoredSql}
            GROUP BY user_id, elearning_id, event_tag
          ) ls
            ON ls.user_id = t.user_id
            AND ls.elearning_id = t.elearning_id
            AND ((ls.event_tag IS NULL AND t.event_tag IS NULL) OR ls.event_tag = t.event_tag)
          LEFT JOIN (
            SELECT user_id, elearning_id, event_tag, MAX(id) AS max_id
            FROM elearning_events
            ${baseSql}
            GROUP BY user_id, elearning_id, event_tag
          ) la
            ON la.user_id = t.user_id
            AND la.elearning_id = t.elearning_id
            AND ((la.event_tag IS NULL AND t.event_tag IS NULL) OR la.event_tag = t.event_tag)
        ) pick ON pick.pick_id = e.id
      ) les
    `;
    // params dipakai 3x (subquery t, ls, la) — urutannya harus sesuai
    fromParams = [...basePar, ...basePar, ...basePar];
  }

  // filter level user / agregasi luar
  const where = [];
  const params = [];

  if (externalRole) { where.push("les.external_role = ?"); params.push(externalRole); }
  if (elearnType)   { where.push("les.elearning_type = ?"); params.push(elearnType); }
  if (q)            { where.push("(u.name LIKE ? OR u.email LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const sql = `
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
    FROM ${fromSql}
    JOIN users u ON u.id = les.user_id
    ${whereSql}
    ORDER BY les.created_at DESC
    LIMIT 1000
  `;

  const [rows] = await db.query(sql, [...fromParams, ...params]);
  return NextResponse.json({ data: rows });
}
