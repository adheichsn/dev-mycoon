import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { pushMyCoonScore } from "@/lib/mdl";

export const dynamic = "force-dynamic";

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await req.json().catch(() => ({}));
        const player_id = Number(body?.player_id);
        if (!player_id) return NextResponse.json({ error: "Missing player_id" }, { status: 400 });

        const [[p]] = await db.query(`SELECT * FROM players WHERE id=? LIMIT 1`, [player_id]);
        if (!p || p.user_id !== token.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

        // Pastikan context MDL lengkap
        let event_tag = p.event_tag || "";
        let elearning_id = p.elearning_id || "";
        let elearning_type = p.elearning_type ?? "";
        let mdl_user_id = p.mdl_user_id || null;

        if (!mdl_user_id) {
            const [[u]] = await db.query(
                `SELECT mydigilearn_user_id FROM users WHERE id=? LIMIT 1`,
                [p.user_id]
            );
            if (u?.mydigilearn_user_id) mdl_user_id = u.mydigilearn_user_id;
        }

        if (!event_tag || !elearning_id) {
            // coba adopsi context dari sesi terbaru yang sudah berkonteks
            const [[ctx]] = await db.query(
                `
        SELECT event_tag, elearning_id, elearning_type, mdl_user_id
        FROM players
        WHERE user_id=? AND COALESCE(event_tag,'')<>'' AND COALESCE(elearning_id,'')<>''
        ORDER BY id DESC LIMIT 1
        `,
                [p.user_id]
            );
            if (ctx) {
                event_tag = event_tag || ctx.event_tag || "";
                elearning_id = elearning_id || ctx.elearning_id || "";
                elearning_type = (elearning_type ?? "") || (ctx.elearning_type ?? "");
                mdl_user_id = mdl_user_id || ctx.mdl_user_id || null;
            }
        }

        // Hitung final score
        const finalScore =
            Number.isFinite(Number(p.last_score)) && Number(p.last_score) > 0
                ? Number(p.last_score)
                : (Number(p.prospecting_and_profiling_score || 0) +
                    Number(p.rapport_score || 0) +
                    Number(p.probing_score || 0) +
                    Number(p.solution_score || 0) +
                    Number(p.objection_and_closing_score || 0));

        if (!Number.isFinite(finalScore) || finalScore <= 0) {
            return NextResponse.json({ error: "No valid score to push" }, { status: 400 });
        }

        // Update context ke row kalau ada perbaikan
        if (
            event_tag !== (p.event_tag || "") ||
            elearning_id !== (p.elearning_id || "") ||
            (elearning_type ?? "") !== (p.elearning_type ?? "") ||
            mdl_user_id !== (p.mdl_user_id || null)
        ) {
            await db.query(
                `UPDATE players SET event_tag=?, elearning_id=?, elearning_type=?, mdl_user_id=? WHERE id=?`,
                [event_tag, elearning_id, elearning_type ?? "", mdl_user_id, p.id]
            );
        }

        // Guard context lengkap
        const contextOk = !!(event_tag && elearning_id && (elearning_type ?? "") !== "" && mdl_user_id);
        let resp = { ok: false, status: 400, json: { message: "missing context" } };

        if (contextOk) {
            resp = await pushMyCoonScore({
                event_tag,
                elearning_id,
                elearning_type,
                user_id: p.user_id,
                mdl_user_id,
                score: finalScore,
            });
        }

        const pushedOk = !!resp?.ok;

        // Simpan jejak + set completed
        await db.query(
            `
      UPDATE players
      SET scenario_json = JSON_MERGE_PATCH(COALESCE(scenario_json, JSON_OBJECT()), ?),
          status='completed',
          last_update = NOW()
      WHERE id=?
      `,
            [
                JSON.stringify({
                    summary: {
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

        // (opsional) buat attempt baru agar siap next run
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
            const [[ns]] = await db.query(`SELECT * FROM players WHERE id=? LIMIT 1`, [ins2.insertId]);
            new_session = ns || null;
        } catch {
            // jika DB tidak punya kolom attempt_no, bagian ini aman di-skip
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
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
