import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdminFromToken } from "@/lib/auth-check";

export async function DELETE(req, props) {
    const params = await props.params;
    const session = await requireAdminFromToken(req);
    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const { id: userId, badgeId } = params;

    try {
        const [result] = await db.query(
            "DELETE FROM user_badges WHERE user_id = ? AND badge_id = ?",
            [userId, badgeId]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json({ error: "Badge not found or not assigned" }, { status: 404 });
        }

        return NextResponse.json({ message: "Badge removed" });
    } catch (error) {
        console.error("DELETE /users/[id]/badges/[badgeId] error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
