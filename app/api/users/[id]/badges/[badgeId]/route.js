import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function DELETE(request, { params }) {
    const userId = params.id;
    const badgeId = params.badgeId;

    if (!userId || !badgeId) {
        return NextResponse.json({ error: "Missing user ID or badge ID" }, { status: 400 });
    }

    try {
        const [existing] = await db.query(
            "SELECT * FROM user_badges WHERE user_id = ? AND badge_id = ?",
            [userId, badgeId]
        );

        if (existing.length === 0) {
            return NextResponse.json({ error: "Badge not assigned to user" }, { status: 404 });
        }

        await db.query(
            "DELETE FROM user_badges WHERE user_id = ? AND badge_id = ?",
            [userId, badgeId]
        );

        return NextResponse.json({ message: "Badge removed successfully" }, { status: 200 });
    } catch (err) {
        console.error("DELETE /api/users/[id]/badges/[badgeId] error:", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
