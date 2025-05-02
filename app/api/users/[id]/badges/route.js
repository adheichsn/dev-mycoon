import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function POST(req, context) {
    const { id: userId } = context.params;
    const { badgeLabel } = await req.json();

    if (!badgeLabel) {
        return NextResponse.json({ error: "Missing badge label" }, { status: 400 });
    }

    const [[badge]] = await db.query("SELECT id FROM badges WHERE label = ?", [badgeLabel]);
    if (!badge) return NextResponse.json({ error: "Badge not found" }, { status: 404 });

    const [existing] = await db.query(
        "SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?", [userId, badge.id]
    );
    if (existing.length > 0) {
        return NextResponse.json({ message: "Already assigned" }, { status: 200 });
    }

    await db.query("INSERT INTO user_badges (user_id, badge_id) VALUES (?, ?)", [userId, badge.id]);
    return NextResponse.json({ message: "Badge granted" }, { status: 201 });
}

export async function DELETE(_, context) {
    const { id: userId, badgeId } = context.params;

    await db.query("DELETE FROM user_badges WHERE user_id = ? AND badge_id = ?", [userId, badgeId]);
    return NextResponse.json({ message: "Badge removed" });
}

