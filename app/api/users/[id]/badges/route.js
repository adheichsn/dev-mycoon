import { db } from "@/lib/db";
import { NextResponse } from "next/server";

// 🔹 GET all badges for a user
export async function GET(req, props) {
    const params = await props.params;
    const { id: userId } = params;

    try {
        const [badges] = await db.query(`
            SELECT b.id, b.label, b.description, b.image_url, ub.created_at
            FROM user_badges ub
            JOIN badges b ON ub.badge_id = b.id
            WHERE ub.user_id = ?
        `, [userId]);

        return NextResponse.json(badges);
    } catch (error) {
        console.error("GET /users/[id]/badges error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

// 🔹 POST assign badge by label
export async function POST(req, { params }) {
    const { id } = await params;
    const userId = id;

    try {
        const { badgeLabel } = await req.json();
        if (!badgeLabel) {
            return NextResponse.json({ error: "Missing badge label" }, { status: 400 });
        }

        const [[badge]] = await db.query("SELECT id FROM badges WHERE label = ?", [badgeLabel]);
        if (!badge) {
            return NextResponse.json({ error: "Badge not found" }, { status: 404 });
        }

        const [existing] = await db.query(
            "SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?",
            [userId, badge.id]
        );
        if (existing.length > 0) {
            return NextResponse.json({ message: "Already assigned" }, { status: 200 });
        }

        await db.query(
            "INSERT INTO user_badges (user_id, badge_id) VALUES (?, ?)",
            [userId, badge.id]
        );

        return NextResponse.json({ message: "Badge granted" }, { status: 201 });
    } catch (error) {
        console.error("POST /users/[id]/badges error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
