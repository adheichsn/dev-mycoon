import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  const [byRole] = await db.query(`
    SELECT COALESCE(external_role,'(none)') AS label, COUNT(*) AS total
    FROM user_elearning_latest_scores
    GROUP BY label
    ORDER BY total DESC
  `);

  const [byType] = await db.query(`
    SELECT COALESCE(elearning_type,'(none)') AS label, COUNT(*) AS total
    FROM user_elearning_latest_scores
    GROUP BY label
    ORDER BY total DESC
  `);

  const [byTag] = await db.query(`
    SELECT COALESCE(event_tag,'(none)') AS label, COUNT(*) AS total
    FROM user_elearning_latest_scores
    GROUP BY label
    ORDER BY total DESC
    LIMIT 10
  `);

  return NextResponse.json({ byRole, byType, byTag });
}
