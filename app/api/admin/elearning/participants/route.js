import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const eventTag = searchParams.get("eventTag") || null;
    const elearnType = searchParams.get("elearnType") || null;
    const externalRole = searchParams.get("externalRole") || null;
    const q = searchParams.get("q") || null;
    const hasStage = searchParams.get("hasStage") || null;

    const baseSql = `
    SELECT
        u.id,
        u.name,
        u.email,
        u.role AS app_role,

        latest.external_role,
        latest.elearning_id,
        latest.elearning_type,
        latest.event_tag AS event_tag,
        latest.created_at AS last_seen,

        pre.created_at     AS pretest_at,
        pre.score          AS pretest_score,

        mat.created_at     AS materi_at,
        mat.score          AS materi_score,

        post.created_at    AS posttest_at,
        post.score         AS posttest_score

    FROM
        (SELECT DISTINCT user_id, elearning_id FROM elearning_events) x
        JOIN users u ON u.id = x.user_id

        JOIN (
            SELECT e1.*
            FROM elearning_events e1
            JOIN (
            SELECT user_id, elearning_id, MAX(id) AS max_id
            FROM elearning_events
            GROUP BY user_id, elearning_id
            ) mx ON mx.user_id = e1.user_id AND mx.elearning_id = e1.elearning_id AND mx.max_id = e1.id
        ) latest ON latest.user_id = x.user_id AND latest.elearning_id = x.elearning_id

        LEFT JOIN (
            SELECT e1.*
            FROM elearning_events e1
            JOIN (
            SELECT user_id, elearning_id, MAX(id) AS max_id
            FROM elearning_events
            WHERE event_tag LIKE 'pretest%'
            GROUP BY user_id, elearning_id
            ) mx ON mx.user_id = e1.user_id AND mx.elearning_id = e1.elearning_id AND mx.max_id = e1.id
        ) pre ON pre.user_id = x.user_id AND pre.elearning_id = x.elearning_id

        LEFT JOIN (
            SELECT e1.*
            FROM elearning_events e1
            JOIN (
            SELECT user_id, elearning_id, MAX(id) AS max_id
            FROM elearning_events
            WHERE event_tag LIKE 'materi%' OR event_tag LIKE 'material%'
            GROUP BY user_id, elearning_id
            ) mx ON mx.user_id = e1.user_id AND mx.elearning_id = e1.elearning_id AND mx.max_id = e1.id
        ) mat ON mat.user_id = x.user_id AND mat.elearning_id = x.elearning_id

        LEFT JOIN (
            SELECT e1.*
            FROM elearning_events e1
            JOIN (
                SELECT user_id, elearning_id, MAX(id) AS max_id
                FROM elearning_events
                WHERE event_tag LIKE 'posttest%'
                GROUP BY user_id, elearning_id
            ) mx ON mx.user_id = e1.user_id AND mx.elearning_id = e1.elearning_id AND mx.max_id = e1.id
        ) post ON post.user_id = x.user_id AND post.elearning_id = x.elearning_id
    `;

    const where = [];
    const params = [];

    if (externalRole) { where.push("latest.external_role = ?"); params.push(externalRole); }
    if (elearnType) { where.push("latest.elearning_type = ?"); params.push(elearnType); }
    if (eventTag) { where.push("latest.event_tag LIKE ?"); params.push(`${eventTag}%`); }
    if (q) { where.push("(u.name LIKE ? OR u.email LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }

    // filter stage presence (opsional)
    if (hasStage === "pretest") where.push("pre.id IS NOT NULL");
    if (hasStage === "materi") where.push("mat.id IS NOT NULL");
    if (hasStage === "posttest") where.push("post.id IS NOT NULL");

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await db.query(
        `
    ${baseSql}
    ${whereSql}
    ORDER BY latest.created_at DESC
    LIMIT 500
    `,
        params
    );

    return NextResponse.json({ data: rows });
}
