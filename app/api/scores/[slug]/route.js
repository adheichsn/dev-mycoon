import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { db } from "@/lib/db";

export async function GET(req, { params }) {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "admin") {
        return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const userId = params.userId;
    const url = new URL(req.url);
    const eventTag = url.searchParams.get("eventTag");
    const elearningId = url.searchParams.get("elearningId");
    const elearningType = url.searchParams.get("elearningType");

    if (!userId || !eventTag || !elearningId) {
        return NextResponse.json({ message: "Missing params" }, { status: 400 });
    }

    const where = ["p.user_id = ?", "p.event_tag = ?", "p.elearning_id = ?"];
    const par = [userId, eventTag, elearningId];
    if (elearningType) { where.push("p.elearning_type = ?"); par.push(elearningType); }

    const [items] = await db.query(
        `
    SELECT p.*, u.name AS userName, u.email AS userEmail
    FROM players p
    JOIN users u ON u.id = p.user_id
    WHERE ${where.join(" AND ")}
    ORDER BY p.created_at DESC
    `,
        par
    );

    return NextResponse.json({ items });
}
