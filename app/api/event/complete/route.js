import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { sendScoreToMDL } from "@/lib/mdl";

// util: pilih skor terbaik yang ada dari row players
function pickScoreFromPlayer(p) {
    const nums = [];
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

    if (n(p?.last_score) != null) nums.push(n(p.last_score));

    // sum komponen bila ada (game kamu punya 5 komponen)
    const compSum =
        (n(p?.prospecting_and_profiling_score) || 0) +
        (n(p?.rapport_score) || 0) +
        (n(p?.probing_score) || 0) +
        (n(p?.solution_score) || 0) +
        (n(p?.objection_and_closing_score) || 0);
    if (compSum > 0) nums.push(compSum);

    // coba baca dari scenario_json
    try {
        const sj = p?.scenario_json ? JSON.parse(p.scenario_json) : {};
        const st = sj?.stages || {};
        const cand = [
            n(st?.finish?.score),
            n(st?.simulation?.score),
            n(st?.posttest?.score),
        ].filter((x) => x != null);
        nums.push(...cand);
    } catch { }

    // ambil nilai terbesar yang ada
    return nums.length ? Math.max(...nums) : null;
}

export async function POST(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await req.json().catch(() => ({}));
        const { player_id } = body || {};
        if (!player_id) return NextResponse.json({ error: "Missing player_id" }, { status: 400 });

        // ambil sesi yang akan ditutup
        const [[p]] = await db.query(`SELECT * FROM players WHERE id = ? LIMIT 1`, [player_id]);
        if (!p || p.user_id !== token.id) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        // 1) Tutup sesi saat ini
        await db.query(
            `UPDATE players 
         SET status = 'completed', last_update = NOW() 
       WHERE id = ?`,
            [player_id]
        );

        // 2) Siapkan attempt baru
        await db.query(
            `INSERT INTO players
       (user_id, mdl_user_id, event_tag, elearning_id, elearning_type, attempt_no, status, game_stage_progress, scenario_json)
       VALUES (?, ?, ?, ?, ?, ?, 'in_progress', NULL, JSON_OBJECT())`,
            [p.user_id, p.mdl_user_id, p.event_tag, p.elearning_id, p.elearning_type, (p.attempt_no || 1) + 1]
        );

        const [rows] = await db.query(
            `SELECT * FROM players
         WHERE user_id = ? AND event_tag = ? AND elearning_id = ? AND elearning_type = ?
         ORDER BY attempt_no DESC
         LIMIT 1`,
            [p.user_id, p.event_tag, p.elearning_id, p.elearning_type]
        );

        // 3) === AUTO PUSH SCORE KE MDL
        try {
            let mdlUid = p.mdl_user_id || null;
            if (!mdlUid) {
                const [[u]] = await db.query(
                    `SELECT mydigilearn_user_id FROM users WHERE id = ? LIMIT 1`,
                    [p.user_id]
                );
                mdlUid = u?.mydigilearn_user_id || null;
            }

            let scoreToPush = null;
            const [[best]] = await db.query(
                `SELECT score FROM user_scores
           WHERE user_id = ? AND COALESCE(event_tag,'') = ? 
             AND COALESCE(elearning_id,'') = ? AND COALESCE(elearning_type,'') = ?
           ORDER BY timestamp DESC, id DESC
           LIMIT 1`,
                [p.user_id, p.event_tag || "", String(p.elearning_id || ""), p.elearning_type || ""]
            );
            if (best?.score != null) scoreToPush = Number(best.score);
            if (scoreToPush == null) scoreToPush = pickScoreFromPlayer(p);

            // kirim ke MDL kalau semua data cukup
            if (mdlUid && scoreToPush != null && p.event_tag && p.elearning_id) {
                const res = await sendScoreToMDL({
                    event_tag: p.event_tag,
                    elearning_id: p.elearning_id,
                    elearning_type: p.elearning_type || "",
                    mdl_user_id: mdlUid,
                    score: scoreToPush,
                });
                if (!res.ok) {
                    console.warn("[auto-push MDL] gagal:", res);
                }
            } else {
                // log ringan supaya gampang trace kalau tidak terkirim
                console.warn("[auto-push MDL] skip: data kurang", {
                    mdlUid: !!mdlUid,
                    score: scoreToPush,
                    event_tag: p.event_tag,
                    elearning_id: p.elearning_id,
                });
            }
        } catch (e) {
            console.error("[auto-push MDL] error:", e);
            // jangan gagalkan response utama
        }

        return NextResponse.json({ ok: true, new_session: rows?.[0] || null });
    } catch (e) {
        console.error("POST /api/event/complete error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
