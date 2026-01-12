import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toInt(v, d = null) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : d;
}

// BigInt/Date safe untuk JSON
const toPlain = (o) =>
  JSON.parse(
    JSON.stringify(o, (_, v) =>
      typeof v === "bigint" ? v.toString() : v instanceof Date ? v.toISOString() : v
    )
  );

export async function GET(req) {
  const url = new URL(req.url);

  const q = url.searchParams.get("q") || "";
  const userId = url.searchParams.get("userId") || "";
  const eventTag = url.searchParams.get("eventTag") || "";
  const elearningId = url.searchParams.get("elearningId") || "";
  const elearningType = url.searchParams.get("elearningType"); // bisa null

  const page = Math.max(1, toInt(url.searchParams.get("page"), 1)); // 1-based
  const pageSize = Math.min(200, Math.max(1, toInt(url.searchParams.get("pageSize"), 20)));
  const offset = (page - 1) * pageSize;

  const conn = await db.getConnection();
  try {
    // ----- Build filter -----
    const whereParts = [];
    const whereParams = [];

    if (userId) {
      whereParts.push("p.user_id = ?");
      whereParams.push(Number(userId));
    }
    if (eventTag) {
      whereParts.push("p.event_tag LIKE ?");
      whereParams.push(`%${eventTag}%`);
    }
    if (elearningId) {
      whereParts.push("p.elearning_id = ?");
      whereParams.push(String(elearningId));
    }

    if (elearningType) {
      whereParts.push("p.elearning_type = ?");
      whereParams.push(String(elearningType));
    }

    if (q) {
      whereParts.push(`(
        p.event_tag LIKE ?
        OR p.elearning_id LIKE ?
        OR p.elearning_type LIKE ?
        OR EXISTS (
          SELECT 1 FROM users u
          WHERE u.id = p.user_id AND (u.name LIKE ? OR u.email LIKE ?)
        )
      )`);
      whereParams.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }

    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

    const lastSubSql = `
      SELECT user_id, event_tag, elearning_id, elearning_type, id AS last_id
      FROM (
        SELECT
          p.user_id, p.event_tag, p.elearning_id, p.elearning_type, p.id, p.last_update,
          ROW_NUMBER() OVER (
            PARTITION BY p.user_id, p.event_tag, p.elearning_id, p.elearning_type
            ORDER BY p.last_update DESC, p.id DESC
          ) AS rn
        FROM players p
        ${whereSql}
      ) x
      WHERE x.rn = 1
    `;

    // total grup
    const [cntRows] = await conn.query(
      `SELECT COUNT(*) AS total FROM (${lastSubSql}) t`,
      whereParams
    );
    const total = Number(cntRows?.[0]?.total || 0);

    // agregat per grup
    const aggSubSql = `
      SELECT
        p.user_id, p.event_tag, p.elearning_id, p.elearning_type,
        COUNT(*) AS attempts,
        AVG(p.last_score) AS avgScore,
        MIN(p.last_score) AS minScore,
        MAX(p.last_score) AS maxScore
      FROM players p
      ${whereSql}
      GROUP BY p.user_id, p.event_tag, p.elearning_id, p.elearning_type
    `;

    const [rows] = await conn.query(
      `
      SELECT
        l.user_id        AS userId,
        u.name           AS userName,
        u.email          AS userEmail,
        l.event_tag      AS eventTag,
        l.elearning_id   AS elearningId,
        l.elearning_type AS elearningType,
        a.attempts,
        a.avgScore,
        a.minScore,
        a.maxScore,
        p2.last_update   AS lastTimestamp,
        p2.last_score    AS lastScore
      FROM (${lastSubSql}) l
      JOIN players p2 ON p2.id = l.last_id
      LEFT JOIN users u ON u.id = l.user_id
      JOIN (${aggSubSql}) a
        ON a.user_id = l.user_id
        AND a.event_tag = l.event_tag
        AND a.elearning_id = l.elearning_id
        AND a.elearning_type = l.elearning_type
      ORDER BY p2.last_update DESC, p2.id DESC
      LIMIT ? OFFSET ?
      `,
      // params: lastSub(whereParams) + aggSub(whereParams) + limit/offset
      [...whereParams, ...whereParams, pageSize, offset]
    );

    return new Response(
      JSON.stringify(
        toPlain({
          ok: true,
          page,
          pageSize,
          total,
          data: rows,
        })
      ),
      {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      }
    );
  } catch (e) {
    console.error("GET /api/scores error:", e?.stack || e);
    return new Response(JSON.stringify({ ok: false, message: "Internal error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  } finally {
    conn.release();
  }
}
