import { db } from "@/lib/db";
export const dynamic = "force-dynamic";

function toInt(v, d = null) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : d;
}

export async function GET(req) {
  const url = new URL(req.url);

  const q = url.searchParams.get("q") || "";
  const userId = url.searchParams.get("userId") || "";
  const eventTag = url.searchParams.get("eventTag") || "";
  const elearningId = url.searchParams.get("elearningId") || "";
  const elearningType = url.searchParams.get("elearningType") || "";

  const page = Math.max(1, toInt(url.searchParams.get("page"), 1));
  const pageSize = Math.min(200, Math.max(1, toInt(url.searchParams.get("pageSize"), 20)));
  const offset = (page - 1) * pageSize;

  const conn = await db.getConnection();
  try {
    const where = [], args = [];
    if (userId) { where.push("p.user_id = ?"); args.push(Number(userId)); }
    if (eventTag) { where.push("p.event_tag LIKE ?"); args.push(`%${eventTag}%`); }
    if (elearningId) { where.push("p.elearning_id = ?"); args.push(String(elearningId)); }
    if (elearningType) { where.push("p.elearning_type = ?"); args.push(elearningType); }

    if (q) {
      where.push(`(
        u.name LIKE ? OR u.email LIKE ? OR
        p.event_tag LIKE ? OR
        CAST(p.elearning_id AS CHAR) LIKE ? OR
        IFNULL(p.elearning_type,'') LIKE ?
      )`);
      args.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }

    // --- PEMBENARAN DI SINI ---
    // Tambahkan kondisi agar data lama tanpa flag tetap kebaca
    const filterNonPretest = `
      (
        JSON_EXTRACT(COALESCE(p.scenario_json, JSON_OBJECT()), '$.summary.any_non_pretest_finished') IN (true, 1)
        OR (
          (
            COALESCE(p.prospecting_and_profiling_score,0)
            + COALESCE(p.rapport_score,0)
            + COALESCE(p.probing_score,0)
            + COALESCE(p.solution_score,0)
            + COALESCE(p.objection_and_closing_score,0)
          ) > 0
          OR p.last_score IS NOT NULL
          OR JSON_EXTRACT(COALESCE(p.scenario_json, JSON_OBJECT()), '$.stages.simulation.finished') IN (true, 1)
          OR JSON_EXTRACT(COALESCE(p.scenario_json, JSON_OBJECT()), '$.stages.posttest.finished') IN (true, 1)
        )
      )
    `;

    where.push(filterNonPretest);

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [countRows] = await conn.query(
      `
      SELECT COUNT(*) AS total FROM (
        SELECT 1
        FROM players p
        LEFT JOIN users u ON u.id = p.user_id
        ${whereSql}
        GROUP BY p.user_id, p.event_tag, p.elearning_id, p.elearning_type
      ) x
      `,
      args
    );

    const total = countRows?.[0]?.total || 0;

    const [rows] = await conn.query(
      `
      SELECT
        p.user_id           AS userId,
        u.name              AS userName,
        u.email             AS userEmail,
        p.event_tag         AS eventTag,
        p.elearning_id      AS elearningId,
        p.elearning_type    AS elearningType,
        COUNT(*)            AS attempts,
        AVG(p.last_score)   AS avgScore,
        MIN(p.last_score)   AS minScore,
        MAX(p.last_score)   AS maxScore,
        MAX(p.last_update)  AS lastTimestamp,
        (
          SELECT pp.last_score
          FROM players pp
          WHERE
            pp.user_id = p.user_id
            AND pp.event_tag = p.event_tag
            AND pp.elearning_id = p.elearning_id
            AND (pp.elearning_type <=> p.elearning_type)
          ORDER BY pp.last_update DESC, pp.id DESC
          LIMIT 1
        ) AS lastScore
      FROM players p
      LEFT JOIN users u ON u.id = p.user_id
      ${whereSql}
      GROUP BY p.user_id, p.event_tag, p.elearning_id, p.elearning_type
      ORDER BY lastTimestamp DESC
      LIMIT ? OFFSET ?
      `,
      [...args, pageSize, offset]
    );

    return Response.json({ ok: true, page, pageSize, total, data: rows }, { status: 200 });
  } catch (e) {
    console.error("GET /api/scores error:", e);
    return Response.json({ ok: false, message: "Internal error" }, { status: 500 });
  } finally {
    conn.release();
  }
}
