// /app/api/event/complete/route.js
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { pushMyCoonScore } from "@/lib/mdl";

export const dynamic = "force-dynamic";

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token)
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await req.json().catch(() => ({}));
        const player_id = Number(body?.player_id);
        if (!player_id) {
            return NextResponse.json(
                { error: "Missing player_id" },
                { status: 400 }
            );
        }

        const [[p]] = await db.query(
            `SELECT * FROM players WHERE id=? LIMIT 1`,
            [player_id]
        );
        if (!p || p.user_id !== token.id) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        // --- Resolve context awal dari row ini
        let event_tag = p.event_tag || "";
        let elearning_id = p.elearning_id || "";
        let elearning_type = p.elearning_type ?? "";
        let mdl_user_id = p.mdl_user_id || null;

        // --- fallback mdl_user_id dari tabel users
        if (!mdl_user_id) {
            const [[u]] = await db.query(
                `SELECT mydigilearn_user_id FROM users WHERE id=? LIMIT 1`,
                [p.user_id]
            );
            if (u?.mydigilearn_user_id) {
                mdl_user_id = u.mydigilearn_user_id;
            }
        }

        // --- fallback context dari attempt sebelumnya user ini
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
                mdl_user_id =
                    mdl_user_id || ctx.mdl_user_id || mdl_user_id;
            }
        }

        // --- hitung final score (pakai last_score kalau ada, else total stage)
        const finalScore =
            Number.isFinite(Number(p.last_score)) && Number(p.last_score) > 0
                ? Number(p.last_score)
                : Number(p.prospecting_and_profiling_score || 0) +
                Number(p.rapport_score || 0) +
                Number(p.probing_score || 0) +
                Number(p.solution_score || 0) +
                Number(p.objection_and_closing_score || 0);

        if (!Number.isFinite(finalScore) || finalScore <= 0) {
            return NextResponse.json(
                { error: "No valid score to push" },
                { status: 400 }
            );
        }

        // simpan context final & status completed di row player
        await db.query(
            `
      UPDATE players SET
        event_tag      = IFNULL(NULLIF(?, ''), event_tag),
        elearning_id   = IFNULL(NULLIF(?, ''), elearning_id),
        elearning_type = IFNULL(NULLIF(?, ''), elearning_type),
        mdl_user_id    = IFNULL(?, mdl_user_id),
        status         = 'completed',
        last_score     = ?,
        last_update    = NOW()
      WHERE id=?
      `,
            [
                event_tag,
                elearning_id,
                elearning_type ?? "",
                mdl_user_id,
                finalScore,
                p.id,
            ]
        );

        // siapin data utk push MDL
        const contextOk =
            !!event_tag &&
            !!elearning_id &&
            !!mdl_user_id;

        let resp = {
            ok: false,
            status: 400,
            json: { message: "missing context" },
            payload: null,
        };

        if (contextOk) {
            resp = await pushMyCoonScore({
                event_tag,
                elearning_id,
                elearning_type,
                user_id: p.user_id,      // id myCoon
                mdl_user_id,             // mydigilearn_user_id
                score: finalScore,
            });
        }

        const pushedOk = !!resp?.ok;

        // tulis log push ke scenario_json.summary
        await db.query(
            `
      UPDATE players
      SET scenario_json = JSON_MERGE_PATCH(COALESCE(scenario_json, JSON_OBJECT()), ?)
      WHERE id=?
      `,
            [
                JSON.stringify({
                    summary: {
                        mdl_score_payload: resp?.payload || null,
                        mdl_score_pushed: pushedOk,
                        mdl_score_pushed_at: new Date().toISOString(),
                        mdl_score_push_response: {
                            ok: pushedOk,
                            status: resp?.status ?? null,
                            error: resp?.error ?? null,
                            message: resp?.json?.message ?? null,
                        },
                    },
                }),
                p.id,
            ]
        );

        // optional: buat sesi baru (attempt selanjutnya)
        let new_session = null;
        try {
            const [ins2] = await db.query(
                `
        INSERT INTO players
          (user_id, mdl_user_id, event_tag, elearning_id, elearning_type, attempt_no, status, scenario_json)
        VALUES
          (?, ?, ?, ?, ?, ?, 'in_progress', JSON_OBJECT())
        `,
                [
                    p.user_id,
                    mdl_user_id,
                    event_tag,
                    elearning_id,
                    elearning_type,
                    (Number(p.attempt_no) || 1) + 1,
                ]
            );
            const [[ns]] = await db.query(
                `SELECT * FROM players WHERE id=? LIMIT 1`,
                [ins2.insertId]
            );
            new_session = ns || null;
        } catch {
            // gak apa-apa kalau ini gagal, bukan blocker
        }

        return NextResponse.json({
            ok: true,
            pushed: pushedOk,
            score: finalScore,
            response: resp,
            new_session,
        });
    } catch (e) {
        console.error("POST /api/event/complete error:", e);
        return NextResponse.json(
            { error: "Internal Server Error" },
            { status: 500 }
        );
    }
}
