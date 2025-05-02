import { db } from "@/lib/db";
import { NextResponse } from "next/server";

// GET all badges (no auth)
export async function GET() {
    try {
        const [badges] = await db.query("SELECT * FROM badges");
        return NextResponse.json(badges);
    } catch (err) {
        console.error("GET /api/badges error:", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

// Assign badge to user (no auth)
export async function POST(req) {
    try {
        const body = await req.json();
        const { userId, email, badgeLabel } = body;

        if (!badgeLabel || (!userId && !email)) {
            return NextResponse.json({ error: "Missing fields" }, { status: 400 });
        }

        // Resolve user ID by email if needed
        let resolvedUserId = userId;
        if (!userId && email) {
            const [user] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
            if (user.length === 0) {
                return NextResponse.json({ error: "User not found" }, { status: 404 });
            }
            resolvedUserId = user[0].id;
        }

        // Find badge ID
        const [badge] = await db.query("SELECT id FROM badges WHERE label = ?", [badgeLabel]);
        if (badge.length === 0) {
            return NextResponse.json({ error: "Badge not found" }, { status: 404 });
        }
        const badgeId = badge[0].id;

        // Check if already assigned
        const [existing] = await db.query(
            "SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?",
            [resolvedUserId, badgeId]
        );
        if (existing.length > 0) {
            return NextResponse.json({ message: "Already assigned" }, { status: 200 });
        }

        // Assign badge
        await db.query("INSERT INTO user_badges (user_id, badge_id) VALUES (?, ?)", [
            resolvedUserId,
            badgeId,
        ]);

        return NextResponse.json({ message: "Badge granted" }, { status: 201 });
    } catch (error) {
        console.error("POST /api/badges error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
