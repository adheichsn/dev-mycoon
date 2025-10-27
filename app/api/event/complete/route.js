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

        const body = await req.json();
        const { player_id } = body || {};
        if (!player_id) {
            return NextResponse.json({ error: "Missing player_id" }, { status: 400 });
        }

        // ambil data player
        const [[p]] = await db.query(
            `SELECT * FROM players WHERE id = ? LIMIT 1`,
            [player_id]
        );
        if (!p || p.user_id !== token.id) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        // mark status completed
        await db.query(
            `UPDATE players
       SET status = 'completed',
           last_update = NOW()
       WHERE id = ?`,
            [player_id]
        );

        // cek apakah kita udah pernah push score
        const [[jf]] = await db.query(
            `
      SELECT
        JSON_EXTRACT(COALESCE(scenario_json, JSON_OBJECT()), '$.summary.mdl_score_pushed') AS pushed,
        JSON_EXTRACT(COALESCE(scenario_json, JSON_OBJECT()), '$.stages.finish.score') AS finish_score
      FROM players
      WHERE id = ?
      `,
            [player_id]
        );

        const pushed = jf?.pushed === 1 || jf?.pushed === true;
        const score = Number.isFinite(Number(jf?.finish_score))
            ? Number(jf.finish_score)
            : Number(p.last_score || 0);

        if (!pushed && Number.isFinite(score)) {
            // ambil mdl_user_id
            let mdlUid = p.mdl_user_id || null;
            if (!mdlUid) {
                const [[u]] = await db.query(
                    `SELECT mydigilearn_user_id
           FROM users
           WHERE id = ?
           LIMIT 1`,
                    [p.user_id]
                );
                mdlUid = u?.mydigilearn_user_id || null;
            }

            const resp = await pushMyCoonScore({
                event_tag: p.event_tag || "",
                elearning_id: p.elearning_id || 0,
                elearning_type: p.elearning_type || "",
                user_id: p.user_id,
                mdl_user_id: mdlUid,
                score: Number(score),
            });

            await db.query(
                `
        UPDATE players
        SET scenario_json = JSON_MERGE_PATCH(
          COALESCE(scenario_json, JSON_OBJECT()),
          ?
        )
        WHERE id = ?
        `,
                [
                    JSON.stringify({
                        summary: {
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
        }

        // bikin attempt baru untuk next run
        await db.query(
            `
      INSERT INTO players
      (
        user_id,
        mdl_user_id,
        event_tag,
        elearning_id,
        elearning_type,
        attempt_no,
        status,
        game_stage_progress,
        scenario_json
      )
      VALUES (?, ?, ?, ?, ?, ?, 'in_progress', NULL, JSON_OBJECT())
      `,
            [
                p.user_id,
                p.mdl_user_id,
                p.event_tag,
                p.elearning_id,
                p.elearning_type,
                p.attempt_no + 1,
            ]
        );

        const [rows] = await db.query(
            `
      SELECT *
      FROM players
      WHERE user_id = ?
        AND event_tag = ?
        AND elearning_id = ?
        AND elearning_type = ?
      ORDER BY attempt_no DESC
      LIMIT 1
      `,
            [p.user_id, p.event_tag, p.elearning_id, p.elearning_type]
        );

        return NextResponse.json(
            {
                ok: true,
                new_session: rows?.[0] || null,
            },
            { status: 200 }
        );
    } catch (e) {
        console.error("POST /api/event/complete error:", e);
        return NextResponse.json(
            { error: "Internal Server Error" },
            { status: 500 }
        );
    }
}
