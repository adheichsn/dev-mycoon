// /app/api/event/retry-push/route.js
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { pushMyCoonScore } from "@/lib/mdl";

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { player_id, force } = await req.json();
        if (!player_id) return NextResponse.json({ error: "Missing player_id" }, { status: 400 });

        const [[p]] = await db.query(`SELECT * FROM players WHERE id = ? LIMIT 1`, [player_id]);
        if (!p || (token.role !== "admin" && p.user_id !== token.id)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const [[sj]] = await db.query(
            `SELECT
         JSON_EXTRACT(COALESCE(scenario_json, JSON_OBJECT()), '$.stages.finish.score') AS finish_score,
         JSON_EXTRACT(COALESCE(scenario_json, JSON_OBJECT()), '$.summary.mdl_score_pushed') AS pushed
       FROM players WHERE id = ?`,
            [player_id]
        );
        const already = sj?.pushed === 1 || sj?.pushed === true;
        if (already && !force) return NextResponse.json({ ok: true, skipped: "already_pushed" });

        const scoreFromFinish = Number.isFinite(Number(sj?.finish_score)) ? Number(sj.finish_score) : null;
        const score = scoreFromFinish ?? Number(p.last_score || 0);

        let mdlUid = p.mdl_user_id || null;
        if (!mdlUid) {
            const [[u]] = await db.query(`SELECT mydigilearn_user_id FROM users WHERE id = ? LIMIT 1`, [p.user_id]);
            mdlUid = u?.mydigilearn_user_id || null;
        }

        const resp = await pushMyCoonScore({
            event_tag: p.event_tag || "",
            elearning_id: p.elearning_id || 0,
            elearning_type: p.elearning_type || "",
            user_id: p.user_id,
            mdl_user_id: mdlUid,
            score: Number(score || 0),
        });

        await db.query(
            `
            UPDATE players
            SET scenario_json = JSON_MERGE_PATCH(COALESCE(scenario_json, JSON_OBJECT()), ?)
            WHERE id = ?
            `,
            [
                JSON.stringify({
                    summary: {
                        mdl_score_payload: resp?.payload || null,
                        mdl_score_pushed: !!resp?.ok,
                        mdl_score_pushed_at: new Date().toISOString(),
                        mdl_score_push_response: {
                            ok: !!resp?.ok,
                            status: resp?.status ?? null,
                            error: resp?.error ?? null,
                            message: resp?.json?.message ?? null,
                        },
                    },
                }),
                player_id,
            ]
        );

        return NextResponse.json({ ok: !!resp?.ok, resp });
    } catch (e) {
        console.error("POST /api/event/retry-push error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
