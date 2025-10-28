// /app/api/event/retry-push/route.js
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { pushMyCoonScore } from "@/lib/mdl";

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { player_id, force } = await req.json();
        if (!player_id) {
            return NextResponse.json(
                { error: "Missing player_id" },
                { status: 400 }
            );
        }

        // Ambil data player yang mau di-push ulang
        const [[p]] = await db.query(
            `SELECT * FROM players WHERE id = ? LIMIT 1`,
            [player_id]
        );
        if (!p || (token.role !== "admin" && p.user_id !== token.id)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        // Cek apakah sebelumnya sudah sukses push, supaya kita nggak dobel tanpa "force"
        const [[sj]] = await db.query(
            `
      SELECT 
        JSON_EXTRACT(COALESCE(scenario_json, JSON_OBJECT()), '$.stages.finish.score') AS finish_score,
        JSON_EXTRACT(COALESCE(scenario_json, JSON_OBJECT()), '$.summary.mdl_score_pushed') AS pushed
      FROM players WHERE id = ?
      `,
            [player_id]
        );

        const already = sj?.pushed === 1 || sj?.pushed === true;
        if (already && !force) {
            return NextResponse.json({ ok: true, skipped: "already_pushed" });
        }

        // Ambil skor final yang mau dipush
        const score = Number.isFinite(Number(sj?.finish_score))
            ? Number(sj.finish_score)
            : Number(p.last_score || 0);

        // Pastikan kita punya mdl_user_id (mydigilearn_user_id)
        let mdlUid = p.mdl_user_id || null;
        if (!mdlUid) {
            const [[u]] = await db.query(
                `SELECT mydigilearn_user_id FROM users WHERE id = ? LIMIT 1`,
                [p.user_id]
            );
            mdlUid = u?.mydigilearn_user_id || null;
        }

        // Pastikan kita punya context lengkap (event_tag, elearning_id, elearning_type)
        let event_tag = p.event_tag || "";
        let elearning_id = p.elearning_id || "";
        let elearning_type = p.elearning_type ?? "";

        // fallback context dari attempt user yang lain kalau row ini kosong
        if (!event_tag || !elearning_id) {
            const [[ctx]] = await db.query(
                `
        SELECT event_tag, elearning_id, elearning_type, mdl_user_id
        FROM players
        WHERE user_id=? 
          AND COALESCE(event_tag,'')<>'' 
          AND COALESCE(elearning_id,'')<>''
        ORDER BY id DESC
        LIMIT 1
        `,
                [p.user_id]
            );

            if (ctx) {
                event_tag = event_tag || ctx.event_tag || "";
                elearning_id = elearning_id || ctx.elearning_id || "";
                elearning_type =
                    (elearning_type ?? "") || (ctx.elearning_type ?? "");
                mdlUid = mdlUid || ctx.mdl_user_id || mdlUid;
            }
        }

        // Kirim ulang ke MDL
        const resp = await pushMyCoonScore({
            event_tag,
            elearning_id,
            elearning_type,
            user_id: p.user_id,      // ID user di myCoon
            mdl_user_id: mdlUid,     // ID user di MDL (mydigilearn_user_id)
            score: Number(score || 0),
        });

        // Simpan audit push-nya ke scenario_json.summary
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
        return NextResponse.json(
            { error: "Internal Server Error" },
            { status: 500 }
        );
    }
}
