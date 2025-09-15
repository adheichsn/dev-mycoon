import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/middleware/auth';

// GET /api/scores
export async function GET(req) {
    const session = await requireAdmin(req);
    if (!session) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 403,
            headers: { "Content-Type": "application/json" },
        });
    }

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId') || null;
    const eventTag = searchParams.get('eventTag') || null;
    const q = (searchParams.get('q') || '').trim();

    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('pageSize') || '50', 10)));
    const offset = (page - 1) * pageSize;

    const connection = await db.getConnection();
    try {
        const unionSql = `
      SELECT
        us.user_id,
        us.event_tag,
        us.elearning_id,
        NULL AS elearning_type,
        us.score,
        us.timestamp
      FROM user_scores us

      UNION ALL

      SELECT
        p.user_id,
        p.event_tag,
        p.elearning_id,
        p.elearning_type,
        COALESCE(
          p.last_score,
          ROUND(
            (
              COALESCE(NULLIF(p.prospecting_and_profiling_score, 0), 0) +
              COALESCE(NULLIF(p.rapport_score,                      0), 0) +
              COALESCE(NULLIF(p.probing_score,                      0), 0) +
              COALESCE(NULLIF(p.solution_score,                     0), 0) +
              COALESCE(NULLIF(p.objection_and_closing_score,        0), 0)
            ) / NULLIF(
              (p.prospecting_and_profiling_score > 0) +
              (p.rapport_score                      > 0) +
              (p.probing_score                      > 0) +
              (p.solution_score                     > 0) +
              (p.objection_and_closing_score        > 0),
              0
            )
          )
        ) AS score,
        p.last_update AS timestamp
      FROM players p
      WHERE
        p.event_tag IS NOT NULL
        AND (
          p.last_score IS NOT NULL OR
          (p.prospecting_and_profiling_score > 0 OR
           p.rapport_score                   > 0 OR
           p.probing_score                   > 0 OR
           p.solution_score                  > 0 OR
           p.objection_and_closing_score     > 0)
        )
    `;

        // Build WHERE untuk filter setelah UNION
        const where = [];
        const vals = [];
        if (userId) { where.push('x.user_id = ?'); vals.push(userId); }
        if (eventTag) { where.push('x.event_tag = ?'); vals.push(eventTag); }
        if (q) {
            where.push(`(
        u.name LIKE ? OR u.email LIKE ? OR
        x.event_tag LIKE ? OR x.elearning_id LIKE ? OR x.elearning_type LIKE ?
      )`);
            vals.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

        // Hitung total kelompok (user_id + event_tag + elearning_id)
        const [cnt] = await connection.query(
            `
      SELECT COUNT(*) AS total
      FROM (
        SELECT x.user_id, x.event_tag, x.elearning_id
        FROM (${unionSql}) x
        JOIN users u ON u.id = x.user_id
        ${whereSql}
        GROUP BY x.user_id, x.event_tag, x.elearning_id
      ) t
      `,
            vals
        );
        const total = cnt?.[0]?.total || 0;

        // Ambil halaman data (agg per (user, tag, elearning))
        const [rows] = await connection.query(
            `
      SELECT
        x.user_id,
        u.name  AS user_name,
        u.email AS user_email,
        x.event_tag,
        x.elearning_id,
        -- elearning_type terbaru (urut timestamp desc)
        SUBSTRING_INDEX(
          GROUP_CONCAT(COALESCE(x.elearning_type, '') ORDER BY x.timestamp DESC SEPARATOR ','),
          ',', 1
        ) AS elearning_type,
        -- last score
        SUBSTRING_INDEX(
          GROUP_CONCAT(COALESCE(x.score, 0) ORDER BY x.timestamp DESC SEPARATOR ','),
          ',', 1
        ) AS last_score,
        MAX(x.timestamp) AS last_timestamp,
        COUNT(*)         AS attempts,
        ROUND(AVG(x.score), 2) AS avg_score,
        MIN(x.score)     AS min_score,
        MAX(x.score)     AS max_score
      FROM
        (${unionSql}) x
      JOIN users u ON u.id = x.user_id
      ${whereSql}
      GROUP BY x.user_id, x.event_tag, x.elearning_id
      ORDER BY last_timestamp DESC
      LIMIT ? OFFSET ?
      `,
            [...vals, pageSize, offset]
        );

        return new Response(JSON.stringify({
            page, pageSize, total,
            data: rows.map(r => ({
                userId: r.user_id,
                userName: r.user_name,
                userEmail: r.user_email,
                eventTag: r.event_tag,
                elearningId: r.elearning_id,
                elearningType: r.elearning_type || null,
                lastScore: r.last_score != null ? Number(r.last_score) : null,
                lastTimestamp: r.last_timestamp,
                attempts: Number(r.attempts || 0),
                avgScore: r.avg_score != null ? Number(r.avg_score) : null,
                minScore: r.min_score != null ? Number(r.min_score) : null,
                maxScore: r.max_score != null ? Number(r.max_score) : null
            }))
        }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
        });
    } catch (err) {
        console.error('GET /api/scores error:', err);
        return new Response(JSON.stringify({ error: "Internal Server Error" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    } finally {
        connection.release();
    }
}
