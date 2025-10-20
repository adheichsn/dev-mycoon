import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

function getEventContext(urlStr) {
    const url = new URL(urlStr);
    const getLast = (sp, k) => {
        const all = sp.getAll(k);
        return all.length ? all[all.length - 1] : null; // last-wins
    };
    return {
        event_tag: getLast(url.searchParams, "event-tag"),
        elearning_id: getLast(url.searchParams, "elearning-id"),
        elearning_type: getLast(url.searchParams, "elearning-type") || "",
        mdl_user_id: getLast(url.searchParams, "mydigilearn-user-id"),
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
            WHERE user_id = ? AND event_tag = ? AND elearning_id = ? AND elearning_type = ?
            ORDER BY attempt_no DESC
            LIMIT 1`,
            [token.id, event_tag, elearning_id, elearning_type]
        );

        let session = rows?.[0];

        if (!session || session.status !== "in_progress") {
            const nextAttempt = session ? session.attempt_no + 1 : 1;
            await db.query(
                `INSERT INTO players
                (user_id, mdl_user_id, event_tag, elearning_id, elearning_type, attempt_no, status, game_stage_progress, scenario_json)
                VALUES (?, ?, ?, ?, ?, ?, 'in_progress', NULL, JSON_OBJECT())`,
                [token.id, mdl_user_id, event_tag, elearning_id, elearning_type, nextAttempt]
            );

            const [created] = await db.query(
                `SELECT * FROM players
                WHERE user_id = ? AND event_tag = ? AND elearning_id = ? AND elearning_type = ? AND attempt_no = ?
                LIMIT 1`,
                [token.id, event_tag, elearning_id, elearning_type, nextAttempt]
            );
            session = created?.[0];
        }

        return NextResponse.json({ ok: true, session });
    } catch (e) {
        console.error("POST /api/event/ensure error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
