// /app/api/event/ensure/route.js
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

export const dynamic = "force-dynamic";

const gv = (sp, ...keys) => {
    for (const k of keys) {
        const v = sp.get(k);
        if (v != null) return String(v);
    }
    return "";
};

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token)
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const sp = new URL(req.url).searchParams;

        const ctx = {
            event_tag: gv(sp, "event-tag", "event_tag", "eventTag") || "",
            elearning_id: gv(sp, "elearning-id", "elearning_id", "elearningId") || "",
            elearning_type:
                gv(sp, "elearning-type", "elearning_type", "elearningType") || "",
            mdl_user_id:
                gv(
                    sp,
                    "mydigilearn-user-id",
                    "mydigilearn_user_id",
                    "mydigilearnUserId"
                ) || "",
        };

        console.log("ENSURE HIT", {
            user_id: token.id,
            ctx,
        });

        // minimal harus punya event_tag & elearning_id
        if (!ctx.event_tag || !ctx.elearning_id) {
            return NextResponse.json(
                { error: "Missing context (event_tag/elearning_id)" },
                { status: 400 }
            );
        }

        // fallback mdl uid dari tabel users
        if (!ctx.mdl_user_id) {
            const [[u]] = await db.query(
                `SELECT mydigilearn_user_id FROM users WHERE id=? LIMIT 1`,
                [token.id]
            );
            if (u?.mydigilearn_user_id)
                ctx.mdl_user_id = String(u.mydigilearn_user_id);
        }

        // (1) adopsi orphan yang sudah punya score tapi belum ada context
        const [[orphan]] = await db.query(
            `
                SELECT id
                FROM players
                WHERE user_id = ?
                  AND (event_tag IS NULL OR event_tag = '')
                  AND (elearning_id IS NULL OR elearning_id = '')
                  AND (elearning_type IS NULL OR elearning_type = '')
                  AND (
                          COALESCE(prospecting_and_profiling_score, 0)
                              + COALESCE(rapport_score, 0)
                              + COALESCE(probing_score, 0)
                              + COALESCE(solution_score, 0)
                              + COALESCE(objection_and_closing_score, 0)
                          ) > 0
                ORDER BY id DESC LIMIT 1
            `,
            [token.id]
        );
        if (orphan) {
            await db.query(
                `
        UPDATE players
        SET event_tag      = IFNULL(NULLIF(?, ''), event_tag),
            elearning_id   = IFNULL(NULLIF(?, ''), elearning_id),
            elearning_type = IFNULL(NULLIF(?, ''), elearning_type),
            mdl_user_id    = IFNULL(?, mdl_user_id)
        WHERE id=?
        `,
                [
                    ctx.event_tag,
                    ctx.elearning_id,
                    ctx.elearning_type,
                    ctx.mdl_user_id || null,
                    orphan.id,
                ]
            );
            const [[updated]] = await db.query(
                `SELECT *
                 FROM players
                 WHERE id = ? LIMIT 1`,
                [orphan.id]
            );
            return NextResponse.json({
                ok: true,
                session: updated,
                reused: true,
                adopted: true,
            });
        }

        // (2) pakai sesi in_progress yang punya context sama
        const [[existing]] = await db.query(
            `
                SELECT id
                FROM players
                WHERE user_id = ?
                  AND COALESCE(event_tag, '') = ?
                  AND COALESCE(elearning_id, '') = ?
                  AND COALESCE(elearning_type, '') = ?
                  AND status = 'in_progress'
                ORDER BY id DESC LIMIT 1
            `,
            [token.id, ctx.event_tag, ctx.elearning_id, ctx.elearning_type]
        );
        if (existing) {
            await db.query(
                `
        UPDATE players SET
          event_tag      = IFNULL(NULLIF(?, ''), event_tag),
          elearning_id   = IFNULL(NULLIF(?, ''), elearning_id),
          elearning_type = IFNULL(NULLIF(?, ''), elearning_type),
          mdl_user_id    = IFNULL(?, mdl_user_id)
        WHERE id=?
        `,
                [
                    ctx.event_tag,
                    ctx.elearning_id,
                    ctx.elearning_type,
                    ctx.mdl_user_id || null,
                    existing.id,
                ]
            );
            const [[refreshed]] = await db.query(
                `SELECT *
                 FROM players
                 WHERE id = ? LIMIT 1`,
                [existing.id]
            );
            return NextResponse.json({
                ok: true,
                session: refreshed,
                reused: true,
                adopted: false,
            });
        }

        // (3) bikin sesi baru
        const [ins] = await db.query(
            `
      INSERT INTO players
      (user_id, mdl_user_id, event_tag, elearning_id, elearning_type, attempt_no, status, scenario_json)
      VALUES
      (?, ?, ?, ?, ?, 1, 'in_progress', JSON_OBJECT())
      `,
            [
                token.id,
                ctx.mdl_user_id || null,
                ctx.event_tag,
                ctx.elearning_id,
                ctx.elearning_type,
            ]
        );
        const [[created]] = await db.query(
            `SELECT id,
                    user_id,
                    mdl_user_id,
                    attempt_id,
                    game_stage_progress,
                    target_company_selected,
                    ivca_company_result,
                    prospecting_and_profiling_score,
                    rapport_score,
                    probing_score,
                    solution_score,
                    objection_and_closing_score,
                    created_at,
                    start_time,
                    event_tag,
                    elearning_id,
                    elearning_type,
                    attempt_no,
                    status,
                    last_stage,
                    last_score,
                    last_update
             FROM players
             WHERE id = ? LIMIT 1`,
            [ins.insertId]
        );
        return NextResponse.json({
            ok: true,
            session: created,
            reused: false,
            adopted: false,
        });
    } catch (e) {
        console.error("POST /api/event/ensure error:", e);
        return NextResponse.json(
            { error: "Internal Server Error" },
            { status: 500 }
        );
    }
}
