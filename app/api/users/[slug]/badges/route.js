import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

// 🔐 Fungsi ambil userId dari slug (bisa angka atau JWT)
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

// 🔹 GET: semua badge yang dimiliki user
export async function GET(_, props) {
    const params = await props.params;
    const userId = await resolveUserId(params.slug);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const [badges] = await db.query(`
            SELECT b.id, b.label, b.description, b.image_url, ub.created_at
            FROM user_badges ub
            JOIN badges b ON ub.badge_id = b.id
            WHERE ub.user_id = ?
        `, [userId]);

        return NextResponse.json(badges);
    } catch (error) {
        console.error("GET /users/[slug]/badges error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

// 🔹 POST: kasih badge ke user berdasarkan label
export async function POST(req, props) {
    const params = await props.params;
    const userId = await resolveUserId(params.slug);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const { badgeLabel } = await req.json();
        if (!badgeLabel) {
            return NextResponse.json({ error: "Missing badge label" }, { status: 400 });
        }

        const [[badge]] = await db.query(
            "SELECT id FROM badges WHERE label = ?",
            [badgeLabel]
        );

        if (!badge) {
            return NextResponse.json({ error: "Badge not found" }, { status: 404 });
        }

        const [existing] = await db.query(
            "SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?",
            [userId, badge.id]
        );

        if (existing.length > 0) {
            return NextResponse.json({ message: "Already assigned" }, { status: 200 });
        }

        await db.query(
            "INSERT INTO user_badges (user_id, badge_id) VALUES (?, ?)",
            [userId, badge.id]
        );

        return NextResponse.json({ message: "Badge granted" }, { status: 201 });
    } catch (error) {
        console.error("POST /users/[slug]/badges error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
