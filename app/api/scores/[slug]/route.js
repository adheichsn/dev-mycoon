import { db } from '@/lib/db';
import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

async function getUserIdFromSlug(slug) {
    if (/^\d+$/.test(slug)) return slug;
    try {
        const { payload } = await jwtVerify(
            slug,
            new TextEncoder().encode(process.env.NEXTAUTH_SECRET)
        );
        return payload?.id ? String(payload.id) : null;
    } catch {
        return null;
    }
}

// GET /api/scores/[slug]?eventTag=...&elearningId=...&page=1&pageSize=50
export async function GET(req, props) {
    const { slug } = await props.params;
    const userId = await getUserIdFromSlug(slug);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const eventTag = searchParams.get('eventTag') || null;
    const elearningId = searchParams.get('elearningId') || null;
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('pageSize') || '50', 10)));
    const offset = (page - 1) * pageSize;

    const connection = await db.getConnection();
    try {
        const where = [];
        const whereVals = [];

        if (eventTag) { where.push('u.event_tag = ?'); whereVals.push(eventTag); }
        if (elearningId) { where.push('u.elearning_id = ?'); whereVals.push(elearningId); }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

        // UNION ALL:
        //   A) user_scores (elearning_type = NULL)
        //   B) players (ringkasan)
        const baseUnionSql = `
      SELECT ? AS user_id,
             us.event_tag,
             us.elearning_id,
             NULL AS elearning_type,
             us.score,
             us.timestamp
      FROM user_scores us
      WHERE us.user_id = ?
      UNION ALL
      SELECT p.user_id,
             p.event_tag,
             p.elearning_id,
             p.elearning_type,
             p.last_score AS score,
             p.last_update AS timestamp
      FROM players p
      WHERE p.user_id = ? AND p.event_tag IS NOT NULL AND p.last_score IS NOT NULL
    `;

        // total groups
        const [countRows] = await connection.query(
            `
      SELECT COUNT(*) AS total
      FROM (
        SELECT u.event_tag, u.elearning_id
        FROM (${baseUnionSql}) u
        ${whereSql}
        GROUP BY u.event_tag, u.elearning_id
      ) t
      `,
            [userId, userId, userId, ...whereVals]
        );
        const total = countRows?.[0]?.total || 0;

        // page data
        const [rows] = await connection.query(
            `
      SELECT
        u.event_tag,
        u.elearning_id,
        SUBSTRING_INDEX(
          GROUP_CONCAT(COALESCE(u.elearning_type,'') ORDER BY u.timestamp DESC SEPARATOR ','),
          ',', 1
        ) AS elearning_type,
        SUBSTRING_INDEX(
          GROUP_CONCAT(COALESCE(u.score, 0) ORDER BY u.timestamp DESC SEPARATOR ','),
          ',', 1
        ) AS last_score,
        MAX(u.timestamp) AS last_timestamp,
        COUNT(*) AS attempts,
        ROUND(AVG(u.score), 2) AS avg_score,
        MIN(u.score) AS min_score,
        MAX(u.score) AS max_score
      FROM
        (${baseUnionSql}) u
      ${whereSql}
      GROUP BY u.event_tag, u.elearning_id
      ORDER BY last_timestamp DESC
      LIMIT ? OFFSET ?
      `,
            [userId, userId, userId, ...whereVals, pageSize, offset]
        );

        return NextResponse.json({
            userId,
            page,
            pageSize,
            total,
            data: rows.map(r => ({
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
        });
    } catch (err) {
        console.error('GET /api/scores/[slug] error:', err);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    } finally {
        connection.release();
    }
}
