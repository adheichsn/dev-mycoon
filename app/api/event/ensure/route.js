import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

export const dynamic = "force-dynamic";

function gv(sp, ...keys) {
    for (const k of keys) {
        const v = sp.get(k);
        if (v != null) return String(v);
    }
    return "";
}

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const sp = new URL(req.url).searchParams;

        // 🔹 Ambil context dari query; normalisasi ke string ('' utk kosong)
        const ctx = {
            event_tag: gv(sp, "event-tag", "event_tag", "eventTag") || "",
            elearning_id: gv(sp, "elearning-id", "elearning_id", "elearningId") || "",
            elearning_type: gv(sp, "elearning-type", "elearning_type", "elearningType") || "",
            // 🔹 perbaikan: handle underscore & dash
            mdl_user_id:
                gv(sp, "mydigilearn-user-id", "mydigilearn_user_id", "mydigilearnUserId") || "",
        };

        // 🔹 Guard wajib context — cegah orphan & 500
        if (!ctx.event_tag || !ctx.elearning_id) {
            return NextResponse.json(
                { error: "Missing context (event_tag/elearning_id)" },
                { status: 400 }
            );
        }

        // 🔹 Fallback mdl_user_id dari tabel users bila kosong
        if (!ctx.mdl_user_id) {
            const [[u]] = await db.query(
                `SELECT mydigilearn_user_id FROM users WHERE id=? LIMIT 1`,
                [token.id]
            );
            if (u?.mydigilearn_user_id) ctx.mdl_user_id = String(u.mydigilearn_user_id);
        }

        // 🔹 Jika ada orphan (tanpa context) yang sudah punya skor → adopsi context
        const [[orphan]] = await db.query(
            `
      SELECT *
      FROM players
      WHERE user_id=?
        AND (event_tag IS NULL OR event_tag = '')
        AND (elearning_id IS NULL OR elearning_id = '')
        AND (elearning_type IS NULL OR elearning_type = '')
        AND (
          COALESCE(prospecting_and_profiling_score,0)
          + COALESCE(rapport_score,0)
          + COALESCE(probing_score,0)
          + COALESCE(solution_score,0)
          + COALESCE(objection_and_closing_score,0)
        ) > 0
      ORDER BY id DESC
      LIMIT 1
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
                [ctx.event_tag, ctx.elearning_id, ctx.elearning_type ?? "", ctx.mdl_user_id || null, orphan.id]
            );

            const [[updated]] = await db.query(`SELECT * FROM players WHERE id=? LIMIT 1`, [orphan.id]);
            return NextResponse.json({ ok: true, session: updated, reused: true, adopted: true });
        }

        // 🔹 Jika sudah ada sesi in_progress dg context sama → pakai itu
        const [[existing]] = await db.query(
            `
      SELECT * FROM players
      WHERE user_id=?
        AND COALESCE(event_tag,'') = ?
        AND COALESCE(elearning_id,'') = ?
        AND COALESCE(elearning_type,'') = ?
        AND status='in_progress'
      ORDER BY id DESC
      LIMIT 1
      `,
            [token.id, ctx.event_tag, ctx.elearning_id, ctx.elearning_type]
        );

        if (existing) {
            const patch = {};
            if (!existing.mdl_user_id && ctx.mdl_user_id) patch.mdl_user_id = ctx.mdl_user_id;
            if (!existing.event_tag && ctx.event_tag) patch.event_tag = ctx.event_tag;
            if (!existing.elearning_id && ctx.elearning_id) patch.elearning_id = ctx.elearning_id;
            if (!existing.elearning_type && ctx.elearning_type) patch.elearning_type = ctx.elearning_type;
            if (Object.keys(patch).length) {
                await db.query(`UPDATE players SET ? WHERE id=?`, [patch, existing.id]);
            }
            return NextResponse.json({
                ok: true,
                session: { ...existing, ...patch },
                reused: true,
                adopted: false,
            });
        }

        // 🔹 Buat sesi baru lengkap dengan context
        const [ins] = await db.query(
            `
            INSERT INTO players
            (user_id, mdl_user_id, event_tag, elearning_id, elearning_type, attempt_no, status, scenario_json)
            VALUES
            (?, ?, ?, ?, ?, 1, 'in_progress', JSON_OBJECT())
            `,
            [token.id, ctx.mdl_user_id || null, ctx.event_tag, ctx.elearning_id, ctx.elearning_type]
        );

        const [[created]] = await db.query(`SELECT * FROM players WHERE id=? LIMIT 1`, [ins.insertId]);
        return NextResponse.json({ ok: true, session: created, reused: false, adopted: false });

    } catch (e) {
        console.error("POST /api/event/ensure error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
