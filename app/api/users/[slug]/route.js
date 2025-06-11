import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/auth";


export async function GET() {
    try {
        const [users] = await db.query(`
            SELECT id, name, email, role, username, location, job_position, gender
            FROM users
        `);
        return NextResponse.json(users);
    } catch (err) {
        console.error("GET /api/users error:", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function PUT(req, props) {
    const { slug } = (await props.params);
    const id = slug;

    const session = await requireAdmin(req);
    // console.log("Token/session:", session);

    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

    const body = await req.json();
    console.log("New data:", body);
    console.log("Updating user ID:", id);

    const { name, email, role, username, location, job_position, trex, gender } = body;

    await db.query(
        `
        UPDATE users 
        SET name = ?, email = ?, role = ?, username = ?, location = ?, job_position = ?, trex = ?, gender = ?
        WHERE id = ?
        `,
        [name, email, role, username, location, job_position, trex, gender, id]
    );

    return NextResponse.json({ message: "User updated" });
}

// delete user
export async function DELETE(req, props) {
    const params = await props.params;
    const session = await requireAdmin(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

    const { id } = params;

    const [result] = await db.query("DELETE FROM users WHERE id = ?", [id]);

    if (result.affectedRows === 0) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "User deleted" });
}

export async function POST(req) {
    try {
        const { userId, email, badgeLabel } = await req.json();

        if (!badgeLabel || (!userId && !email)) {
            return NextResponse.json({ error: "Missing fields" }, { status: 400 });
        }

        // Cari user ID dari email jika belum diberikan
        let resolvedUserId = userId;
        if (!userId && email) {
            const [user] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
            if (user.length === 0) return NextResponse.json({ error: "User not found" }, { status: 404 });
            resolvedUserId = user[0].id;
        }

        const [badge] = await db.query("SELECT id FROM badges WHERE label = ?", [badgeLabel]);
        if (badge.length === 0) return NextResponse.json({ error: "Badge not found" }, { status: 404 });

        const badgeId = badge[0].id;

        const [existing] = await db.query(
            "SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?",
            [resolvedUserId, badgeId]
        );
        if (existing.length > 0) return NextResponse.json({ message: "Already assigned" }, { status: 200 });

        await db.query("INSERT INTO user_badges (user_id, badge_id) VALUES (?, ?)", [resolvedUserId, badgeId]);

        return NextResponse.json({ message: "Badge granted" }, { status: 201 });
    } catch (err) {
        console.error("POST /api/users/badges error:", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}