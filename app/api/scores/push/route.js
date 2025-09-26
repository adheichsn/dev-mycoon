import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { db } from "@/lib/db";

// GET /api/scores?q=&userId=&eventTag=&elearningId=&elearningType=&page=1&pageSize=20
export async function GET(req) {
    // Cek session untuk otentikasi admin
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "admin") {
        return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim();
    const userId = url.searchParams.get("userId") || "";
    const eventTag = url.searchParams.get("eventTag") || "";
    const elearningId = url.searchParams.get("elearningId") || "";
    const elearningType = url.searchParams.get("elearningType") || "";

    const page = Math.max(parseInt(url.searchParams.get("page") || "1", 10), 1);
    const pageSize = Math.min(parseInt(url.searchParams.get("pageSize") || "20", 10), 200);
    const offset = (page - 1) * pageSize;

    // Kondisi WHERE untuk filter query
    const where = ["1=1"];
    const params = [];

    // Filter berdasarkan userId, eventTag, elearningId, elearningType jika ada
    if (userId) { where.push("p.user_id = ?"); params.push(userId); }
    if (eventTag) { where.push("p.event_tag = ?"); params.push(eventTag); }
    if (elearningId) { where.push("p.elearning_id = ?"); params.push(elearningId); }
    if (elearningType) { where.push("p.elearning_type = ?"); params.push(elearningType); }

    // Pencarian bebas berdasarkan q
    let searchSql = "";
    if (q) {
        searchSql = ` AND (
        u.name LIKE ? OR u.email LIKE ? OR
        p.event_tag LIKE ? OR p.elearning_id LIKE ? OR p.elearning_type LIKE ?
    )`;
        params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }

    try {
        // Total groups (jumlah hasil pencarian)
        const [[{ total } = { total: 0 }]] = await db.query(
            `
            SELECT COUNT(*) AS total
            FROM (
                SELECT p.user_id, p.event_tag, p.elearning_id, p.elearning_type
                FROM players p
                JOIN users u ON u.id = p.user_id
                WHERE ${where.join(" AND ")} ${searchSql}
                GROUP BY p.user_id, p.event_tag, p.elearning_id, p.elearning_type
            ) AS g
            `,
            params
        );

        // Ambil data berdasarkan halaman dan filter yang diterapkan
        const [rows] = await db.query(
            `
            SELECT
                g.playerId,
                g.user_id AS userId,
                u.name AS userName,
                u.email AS userEmail,
                g.event_tag AS eventTag,
                g.elearning_id AS elearningId,
                g.elearning_type AS elearningType,
                g.last_score AS lastScore,
                g.attempts,
                g.avg_score AS avgScore,
                g.min_score AS minScore,
                g.max_score AS maxScore,
                g.last_timestamp AS lastTimestamp
            FROM (
                SELECT
                    p.user_id,
                    p.event_tag,
                    p.elearning_id,
                    p.elearning_type,
                    COUNT(*) AS attempts,
                    AVG(p.last_score) AS avg_score,
                    MIN(p.last_score) AS min_score,
                    MAX(p.last_score) AS max_score,
                    MAX(p.created_at) AS last_timestamp,
                    -- last_score terbaru
                    (SELECT p2.last_score FROM players p2
                        WHERE p2.user_id = p.user_id
                        AND p2.event_tag = p.event_tag
                        AND p2.elearning_id = p.elearning_id
                        AND ((p2.elearning_type IS NULL AND p.elearning_type IS NULL) OR p2.elearning_type = p.elearning_type)
                        ORDER BY p2.created_at DESC LIMIT 1
                    ) AS last_score,
                    -- ambil playerId terbaru (buat trigger push ke MDL)
                    (SELECT p2.id FROM players p2
                        WHERE p2.user_id = p.user_id
                        AND p2.event_tag = p.event_tag
                        AND p2.elearning_id = p.elearning_id
                        AND ((p2.elearning_type IS NULL AND p.elearning_type IS NULL) OR p2.elearning_type = p.elearning_type)
                        ORDER BY p2.created_at DESC LIMIT 1
                    ) AS playerId
                FROM players p
                JOIN users u ON u.id = p.user_id
                WHERE ${where.join(" AND ")} ${searchSql}
                GROUP BY p.user_id, p.event_tag, p.elearning_id, p.elearning_type
                ORDER BY last_timestamp DESC
                LIMIT ? OFFSET ?
            ) AS g
            JOIN users u ON u.id = g.user_id
            `,
            [...params, pageSize, offset]
        );

        // Return paginated results
        return NextResponse.json({
            total,
            page,
            pageSize,
            data: rows,
        });
    } catch (err) {
        console.error('❌ Error fetching scores:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
