import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// 🔐 Resolve user ID from slug (angka atau token)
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

export async function GET(_, props) {
    const params = await props.params;
    const userId = await resolveUserId(params.slug);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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
        console.error("GET /users/[slug]/badges/status error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
