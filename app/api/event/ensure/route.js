import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

function getLastFrom(sp, ...keys) {
    for (const k of keys) {
        const all = sp.getAll(k);
        if (all && all.length) return all[all.length - 1];
    }
    return null;
}

function getEventContext(urlStr) {
    const url = new URL(urlStr);
    return {
        event_tag: getLastFrom(url.searchParams, "event-tag", "event_tag", "eventTag"),
        elearning_id: getLastFrom(url.searchParams, "elearning-id", "elearning_id", "elearningId"),
        elearning_type: getLastFrom(url.searchParams, "elearning-type", "elearning_type", "elearningType") || "",
        mdl_user_id: getLastFrom(url.searchParams, "mydigilearn-user-id", "mydigilearn_user_id", "mydigilearnUserId"),
    };
}

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { event_tag, elearning_id, elearning_type, mdl_user_id } = getEventContext(req.url);
        if (!event_tag || !elearning_id) {
            return NextResponse.json({ error: "Missing event context" }, { status: 400 });
        }

        const [rows] = await db.query(
            `SELECT * FROM players
            WHERE user_id = ? AND event_tag = ? AND elearning_id = ? AND COALESCE(elearning_type,'') = ?
            ORDER BY attempt_no DESC
            LIMIT 1`,
            [token.id, event_tag, String(elearning_id), String(elearning_type || "")]
        );

        let session = rows?.[0];

        if (!session || session.status !== "in_progress") {
            const nextAttempt = session ? session.attempt_no + 1 : 1;
            await db.query(
                `INSERT INTO players
                (user_id, mdl_user_id, event_tag, elearning_id, elearning_type, attempt_no, status, game_stage_progress, scenario_json)
                VALUES (?, ?, ?, ?, ?, ?, 'in_progress', NULL, JSON_OBJECT())`,
                [token.id, mdl_user_id || null, event_tag, String(elearning_id), String(elearning_type || ""), nextAttempt]
            );

            const [created] = await db.query(
                `SELECT * FROM players
                WHERE user_id = ? AND event_tag = ? AND elearning_id = ? AND COALESCE(elearning_type,'') = ? AND attempt_no = ?
                LIMIT 1`,
                [token.id, event_tag, String(elearning_id), String(elearning_type || ""), nextAttempt]
            );
            session = created?.[0];
        } else {
            if (!session.mdl_user_id && mdl_user_id) {
                await db.query(`UPDATE players SET mdl_user_id = ? WHERE id = ?`, [mdl_user_id, session.id]);
                session.mdl_user_id = mdl_user_id;
            }
        }

        return NextResponse.json({ ok: true, session });
    } catch (e) {
        console.error("POST /api/event/ensure error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
