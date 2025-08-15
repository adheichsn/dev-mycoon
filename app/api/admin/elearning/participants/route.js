import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const eventTag = searchParams.get("eventTag") || null;
    const elearnType = searchParams.get("elearnType") || null;
    const externalRole = searchParams.get("externalRole") || null;
    const q = searchParams.get("q") || null;

    const where = [];
    const params = [];
    if (eventTag) { where.push("le.event_tag = ?"); params.push(eventTag); }
    if (elearnType) { where.push("le.elearning_type = ?"); params.push(elearnType); }
    if (externalRole) { where.push("le.external_role = ?"); params.push(externalRole); }
    if (q) { where.push("(u.name LIKE ? OR u.email LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await db.query(
        `SELECT u.id, u.name, u.email, u.role AS app_role,
            le.event_tag, le.elearning_id, le.elearning_type, le.external_role,
            le.created_at AS last_seen
     FROM user_latest_elearning le
     JOIN users u ON u.id = le.user_id
     ${whereSql}
     ORDER BY le.created_at DESC
     LIMIT 500`,
        params
    );

    return NextResponse.json({ data: rows });
}
