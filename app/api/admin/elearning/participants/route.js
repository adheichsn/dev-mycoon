import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const eventTag = searchParams.get("eventTag") || null;
    const elearnType = searchParams.get("elearnType") || null;
    const externalRole = searchParams.get("externalRole") || null;
    const q = searchParams.get("q") || null;
    const hasStage = searchParams.get("hasStage");

    const baseSql = `
        SELECT
            u.id,
            u.name,
            u.email,
            u.role AS app_role,
            agg.external_role,
            agg.elearning_id,
            agg.elearning_type,
            agg.latest_tag AS event_tag,
            agg.last_seen,
            agg.pretest_at,
            agg.materi_at,
            agg.posttest_at
        FROM (
            SELECT
            e.user_id,
            e.elearning_id,
            MAX(e.created_at) AS last_seen,
            MAX(CASE WHEN e.event_tag LIKE 'pretest%' THEN e.created_at END) AS pretest_at,
            MAX(CASE WHEN e.event_tag LIKE 'materi%' OR e.event_tag LIKE 'material%' THEN e.created_at END) AS materi_at,
            MAX(CASE WHEN e.event_tag LIKE 'posttest%' THEN e.created_at END) AS posttest_at,
            SUBSTRING_INDEX(GROUP_CONCAT(e.event_tag ORDER BY e.id DESC), ',', 1) AS latest_tag,
            SUBSTRING_INDEX(GROUP_CONCAT(e.elearning_type ORDER BY e.id DESC), ',', 1) AS elearning_type,
            SUBSTRING_INDEX(GROUP_CONCAT(e.external_role ORDER BY e.id DESC), ',', 1) AS external_role
        FROM elearning_events e
        GROUP BY e.user_id, e.elearning_id
        ) agg
            JOIN users u ON u.id = agg.user_id
    `;

    const where = [];
    const params = [];

    if (externalRole) {
        where.push("agg.external_role = ?");
        params.push(externalRole);
    }
    if (elearnType) {
        where.push("agg.elearning_type = ?");
        params.push(elearnType);
    }
    if (eventTag) {
        where.push("agg.latest_tag LIKE ?");
        params.push(`${eventTag}%`);
    }
    if (q) {
        where.push("(u.name LIKE ? OR u.email LIKE ?)");
        params.push(`%${q}%`, `%${q}%`);
    }

    if (hasStage === "pretest") {
        where.push("agg.pretest_at IS NOT NULL");
    }
    if (hasStage === "materi") {
        where.push("agg.materi_at IS NOT NULL");
    }
    if (hasStage === "posttest") {
        where.push("agg.posttest_at IS NOT NULL");
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await db.query(
        `
    ${baseSql}
    ${whereSql}
    ORDER BY agg.last_seen DESC
    LIMIT 500
    `,
        params
    );

    return NextResponse.json({ data: rows });
}
