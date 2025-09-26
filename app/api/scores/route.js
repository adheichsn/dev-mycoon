import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { db } from "@/lib/db";

// GET /api/scores?q=&userId=&eventTag=&elearningId=&elearningType=&page=1&pageSize=20
export async function GET(req) {
  const session = await getServerSession(authOptions);
  
  // Cek apakah pengguna terautentikasi dan berperan sebagai admin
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

  // Menyusun filter WHERE
  const where = [];
  const params = [];

  if (userId)       { where.push("p.user_id = ?"); params.push(userId); }
  if (eventTag)     { where.push("p.event_tag = ?"); params.push(eventTag); }
  if (elearningId)  { where.push("p.elearning_id = ?"); params.push(elearningId); }
  if (elearningType){ where.push("p.elearning_type = ?"); params.push(elearningType); }

  // Search bebas
  let searchSql = "";
  if (q) {
    searchSql = ` AND (
      u.name LIKE ? OR u.email LIKE ? OR
      p.event_tag LIKE ? OR p.elearning_id LIKE ? OR p.elearning_type LIKE ?
    )`;
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }

  try {
    // Menghitung jumlah total hasil query
    const [[{ total } = { total: 0 }]] = await db.query(
      `
      SELECT COUNT(*) AS total
      FROM players p
      JOIN users u ON u.id = p.user_id
      WHERE ${where.join(" AND ")} ${searchSql}
      `,
      params
    );

    // Mengambil data utama
    const [rows] = await db.query(
      `
      SELECT
        p.id AS playerId,
        p.user_id AS userId,
        u.name AS userName,
        u.email AS userEmail,
        p.event_tag AS eventTag,
        p.elearning_id AS elearningId,
        p.elearning_type AS elearningType,
        p.last_score AS lastScore,
        COUNT(*) AS attempts,
        AVG(p.last_score) AS avgScore,
        MIN(p.last_score) AS minScore,
        MAX(p.last_score) AS maxScore,
        MAX(p.created_at) AS lastTimestamp
      FROM players p
      JOIN users u ON u.id = p.user_id
      WHERE ${where.join(" AND ")} ${searchSql}
      GROUP BY p.user_id, p.event_tag, p.elearning_id, p.elearning_type
      ORDER BY lastTimestamp DESC
      LIMIT ? OFFSET ?
      `,
      [...params, pageSize, offset]
    );

    // Mengembalikan hasil dengan total data dan paging
    return NextResponse.json({
      total,
      page,
      pageSize,
      data: rows,
    });
    
  } catch (err) {
    console.error("❌ Error fetching scores:", err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
