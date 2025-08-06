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

export async function PUT(req, context) {
    const { id: badgeId } = (await context.params);

    try {
        const body = await req.json();
        const { label, description, image_url } = body;

        if (!label || !description || !image_url) {
            return NextResponse.json({ error: "Missing fields" }, { status: 400 });
        }

        const [result] = await db.query(
            "UPDATE badges SET label = ?, description = ?, image_url = ? WHERE id = ?",
            [label, description, image_url, badgeId]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json({ error: "Badge not found" }, { status: 404 });
        }

        return NextResponse.json({ message: "Badge updated successfully" }, { status: 200 });
    } catch (error) {
        console.error("PUT /api/badges/[id] error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}