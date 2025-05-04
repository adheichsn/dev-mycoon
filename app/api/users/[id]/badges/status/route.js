export const dynamic = 'force-dynamic';

import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function GET(_req, props) {
    const params = await props.params;
    const userId = params.id;

    try {
        const [allBadges] = await db.query("SELECT * FROM badges");
        const [userBadges] = await db.query(
            "SELECT badge_id FROM user_badges WHERE user_id = ?", [userId]
        );

        const owned = new Set(userBadges.map(b => b.badge_id));

        const result = allBadges.map(badge => ({
            ...badge,
            owned: owned.has(badge.id),
        }));

        return NextResponse.json(result);
    } catch (error) {
        console.error("GET /users/[id]/badges/status error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
