import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// Cek apakah token valid & admin
async function requireAdminFromToken(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) return null;

    try {
        const token = authHeader.split(" ")[1];
        const { payload } = await jwtVerify(
            token,
            new TextEncoder().encode(SECRET)
        );
        if (payload?.role === "admin") return payload;
    } catch {}
    return null;
}

// Resolve user ID dari slug
async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) return slug;
    try {
        const { payload } = await jwtVerify(
            slug,
            new TextEncoder().encode(SECRET)
        );
        return payload?.id ?? null;
    } catch {
        return null;
    }
}

export async function DELETE(req, props) {
    const params = await props.params;
    const isAdmin = await requireAdminFromToken(req);
    if (!isAdmin) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const userId = await resolveUserId(params.slug);
    const { badgeId } = params;

    if (!userId || !badgeId) {
        return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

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
        console.error("DELETE /users/[slug]/badges/[badgeId] error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
