import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function DELETE(req, context) {
    const { id: badgeId } = await context.params;

    try {
        await db.query("DELETE FROM user_badges WHERE badge_id = ?", [badgeId]);

        // Hapus badge dari tabel utama
        const [result] = await db.query("DELETE FROM badges WHERE id = ?", [badgeId]);

        if (result.affectedRows === 0) {
            return NextResponse.json({ error: "Badge not found" }, { status: 404 });
        }

        return NextResponse.json({ message: "Badge deleted successfully" }, { status: 200 });
    } catch (err) {
        console.error("DELETE /api/badges/[id] error:", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
