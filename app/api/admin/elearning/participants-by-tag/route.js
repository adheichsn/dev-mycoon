import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const externalRole = searchParams.get("externalRole") || null;
    const elearnType = searchParams.get("elearnType") || null;
    const eventTag = searchParams.get("eventTag") || null;
    const elearnId = searchParams.get("elearnId") || null;
    const q = searchParams.get("q") || null;

    const where = [];
    const params = [];

    if (externalRole) { where.push("les.external_role = ?"); params.push(externalRole); }
    if (elearnType) { where.push("les.elearning_type = ?"); params.push(elearnType); }
    if (elearnId) { where.push("les.elearning_id = ?"); params.push(elearnId); }
    if (eventTag) { where.push("les.event_tag LIKE ?"); params.push(`${eventTag}%`); }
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
            FROM user_elearning_latest_scores les
            JOIN users u ON u.id = les.user_id
            ${whereSql}
            ORDER BY les.created_at DESC
            LIMIT 1000
        `,
        params
    );

    return NextResponse.json({ data: rows });
}
