// /app/api/scores/push-self/route.js
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { sendScoreToMDL } from "@/lib/mdl";

export const dynamic = "force-dynamic";

const asStr = (v) => (v == null ? "" : String(v));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const computedFrom = (p) =>
    (num(p?.prospecting_and_profiling_score) || 0) +
    (num(p?.rapport_score) || 0) +
    (num(p?.probing_score) || 0) +
    (num(p?.solution_score) || 0) +
    (num(p?.objection_and_closing_score) || 0);

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token?.id) {
            return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
        }

        const { eventTag, elearningId, elearningType = "", source = "best" } =
            await req.json().catch(() => ({}));

        if (!eventTag || !elearningId) {
            return NextResponse.json({ ok: false, message: "Missing eventTag/elearningId" }, { status: 400 });
        }

        const userId = Number(token.id);

        // attempts terbaru untuk kombinasi ini
        const [players] = await db.query(
            `SELECT * FROM players
       WHERE user_id = ? AND COALESCE(event_tag,'') = ? AND COALESCE(elearning_id,'') = ? AND COALESCE(elearning_type,'') = ?
       ORDER BY COALESCE(last_update, created_at) DESC, id DESC`,
            [userId, eventTag, asStr(elearningId), asStr(elearningType)]
        );
        if (!players.length) {
            return NextResponse.json({ ok: false, message: "No attempts found" }, { status: 404 });
        }

        // MDL UID
        let mdlUid = players[0]?.mdl_user_id || null;
        if (!mdlUid) {
            const [[u]] = await db.query(`SELECT mydigilearn_user_id FROM users WHERE id = ? LIMIT 1`, [userId]);
            mdlUid = u?.mydigilearn_user_id || null;
        }
        if (!mdlUid) {
            return NextResponse.json({ ok: false, message: "Missing mydigilearn_user_id" }, { status: 400 });
        }

        // pilih skor: best → computed → latest
        let chosen = source;
        let finalScore = null;

        if (chosen === "best") {
            const [[best]] = await db.query(
                `SELECT score FROM user_scores
         WHERE user_id=? AND COALESCE(event_tag,'')=? AND COALESCE(elearning_id,'')=? AND COALESCE(elearning_type,'')=?
         ORDER BY timestamp DESC, id DESC
         LIMIT 1`,
                [userId, eventTag, asStr(elearningId), asStr(elearningType)]
            );
            if (best?.score != null) {
                finalScore = Number(best.score);
            } else {
                chosen = "computed";
            }
        }

        if (finalScore == null && chosen === "computed") {
            const comp = computedFrom(players[0]);
            if (comp > 0) finalScore = comp;
            else chosen = "latest";
        }

        if (finalScore == null && chosen === "latest") {
            const last = num(players[0]?.last_score);
            if (last != null) finalScore = last;
        }

        if (!Number.isFinite(finalScore)) {
            return NextResponse.json({ ok: false, message: "No score to push" }, { status: 400 });
        }

        // kirim ke MDL (server-side)
        const res = await sendScoreToMDL({
            event_tag: eventTag,
            elearning_id: asStr(elearningId),
            elearning_type: asStr(elearningType),
            mdl_user_id: mdlUid,
            score: finalScore,
        });

        if (!res.ok) {
            return NextResponse.json({ ok: false, message: "Push to MDL failed", result: res }, { status: 502 });
        }

        return NextResponse.json({ ok: true, source: chosen, pushedScore: finalScore, result: res });
    } catch (e) {
        console.error("POST /api/scores/push-self error:", e);
        return NextResponse.json({ ok: false, message: "Internal Server Error" }, { status: 500 });
    }
}
