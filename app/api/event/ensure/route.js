import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

function getParam(url, ...keys) {
    for (const k of keys) {
        const v = url.searchParams.get(k);
        if (v) return v;
    }
    return null;
}

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const url = new URL(req.url);
        const event_tag = getParam(url, "event-tag", "event_tag", "eventTag");
        const elearning_id = getParam(url, "elearning-id", "elearning_id", "elearningId");
        const elearning_type = getParam(url, "elearning-type", "elearning_type", "elearningType");
        const mdl_user_id = getParam(url, "mydigilearn-user-id", "mydigilearn_user_id", "mydigilearnUserId");

        if (!event_tag || !elearning_id) {
            return NextResponse.json({ error: "Missing event context" }, { status: 400 });
        }

        // 1️⃣ coba cari session aktif dengan context ini
        const [existing] = await db.query(
            `SELECT * FROM players
            WHERE user_id = ? AND COALESCE(event_tag,'') = ? AND COALESCE(elearning_id,'') = ?
            ORDER BY id DESC LIMIT 1`,
            [token.id, event_tag, elearning_id]
        );

        let session = existing?.[0] || null;

        // 2️⃣ kalau gak ada, cari session "orphan" (tanpa context)
        if (!session) {
            const [orphans] = await db.query(
                `SELECT * FROM players
                WHERE user_id = ?
                    AND (event_tag IS NULL OR event_tag = '')
                    AND (elearning_id IS NULL OR elearning_id = '')
                ORDER BY id DESC LIMIT 1`,
                [token.id]
            );
            const orphan = orphans?.[0];
            if (orphan) {
                await db.query(
                    `UPDATE players SET event_tag=?, elearning_id=?, elearning_type=?, mdl_user_id=?
                    WHERE id=?`,
                    [event_tag, elearning_id, elearning_type, mdl_user_id, orphan.id]
                );
                const [[upd]] = await db.query(`SELECT * FROM players WHERE id=?`, [orphan.id]);
                session = upd;
            }
        }

        // 3️⃣ kalau tetap gak ada, buat session baru
        if (!session) {
            await db.query(
                `INSERT INTO players (user_id, mdl_user_id, event_tag, elearning_id, elearning_type, status)
                VALUES (?, ?, ?, ?, ?, 'in_progress')`,
                [token.id, mdl_user_id, event_tag, elearning_id, elearning_type]
            );
            const [newRow] = await db.query(
                `SELECT * FROM players WHERE user_id=? AND event_tag=? AND elearning_id=? ORDER BY id DESC LIMIT 1`,
                [token.id, event_tag, elearning_id]
            );
            session = newRow?.[0] || null;
        }

        // 4️⃣ update mdl_user_id kalau ada tapi di DB masih kosong
        if (session && !session.mdl_user_id && mdl_user_id) {
            await db.query(`UPDATE players SET mdl_user_id=? WHERE id=?`, [mdl_user_id, session.id]);
            session.mdl_user_id = mdl_user_id;
        }

        return NextResponse.json({ ok: true, session });
    } catch (e) {
        console.error("POST /api/event/ensure error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
