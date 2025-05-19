import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// 🔐 Resolve user ID from slug (angka langsung atau JWT token)
async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) return slug;
    try {
        const { payload } = await jwtVerify(slug, new TextEncoder().encode(SECRET));
        return payload?.id ?? null;
    } catch {
        return null;
    }
}

// 🔹 GET: Return list badge + info apakah user sudah punya atau belum
export async function GET(_, props) {
    const params = await props.params;
    const userId = await resolveUserId(params.slug);
    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        // Ambil semua badge yang tersedia
        const [allBadges] = await db.query(`
            SELECT id, label, description, image_url FROM badges
        `);

        // Ambil semua badge_id yang dimiliki user
        const [userBadges] = await db.query(`
            SELECT badge_id FROM user_badges WHERE user_id = ?
        `, [userId]);

        const ownedSet = new Set(userBadges.map(b => b.badge_id));

        // Gabungkan data dan tandai yang sudah dimiliki
        const result = allBadges.map(badge => ({
            ...badge,
            owned: ownedSet.has(badge.id),
        }));

        return NextResponse.json(result);
    } catch (error) {
        console.error("GET /users/[slug]/badges/status error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
