export const dynamic = "force-dynamic";

import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

const API_BASE = process.env.MDL_BASE_URL || process.env.SSO_API_BASE_URL || "";
const API_TOKEN = process.env.MDL_API_TOKEN || process.env.EXTERNAL_API_TOKEN || "";
const AUTO_PUSH = (process.env.MDL_AUTO_PUSH || "0") === "1";

async function pushToMDL({ event_tag, elearning_id, elearning_type, mdl_user_id, score }) {
    if (!API_BASE || !API_TOKEN) return { ok: false, skipped: true, reason: "no_mdl_config" };
    const urls = [
        `${API_BASE}/external/mycoon/score`,
        `${API_BASE}/v1/external/mycoon/score`,
    ];
    const payload = {
        event_tag,
        elearning_id: String(elearning_id),
        elearning_type: elearning_type || "",
        user_id: mdl_user_id,
        mdl_user_id: mdl_user_id,
        score: Number(score) || 0,
    };
    for (const url of urls) {
        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_TOKEN}` },
            body: JSON.stringify(payload),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && (json?.success === true || json?.status_code === 200)) return { ok: true, url, json };
        if (res.status !== 404) return { ok: false, url, json, status: res.status };
    }
    return { ok: false, status: 404, json: { message: "all paths not found" } };
}

export async function POST(req) {
    const session = await getServerSession(authOptions);
    if (!session?.user) return Response.json({ ok: false, message: "Unauthorized" }, { status: 401 });

    // kita tidak lagi membutuhkan body.score, tapi tetap baca body untuk override UID & context opsional
    const body = await req.json().catch(() => ({}));

    // override MDL UID dari body (opsional)
    const mdlUidOverride =
        body?.mdl_user_id ??
        body?.mydigilearn_user_id ??
        body?.["mydigilearn-user-id"] ??
        null;

    // context MDL dari cookie (atau override via body)
    const jar = cookies();
    const event_tag = body?.eventTag || jar.get("event-tag")?.value || null;
    const elearning_id = String(body?.elearningId || jar.get("elearning-id")?.value || "");
    const elearning_type = body?.elearningType ?? (jar.get("elearning-type")?.value ?? "");

    if (!event_tag || !elearning_id) {
        return Response.json({ ok: false, message: "Missing eventTag/elearningId" }, { status: 400 });
    }

    const userId = Number(session.user.id);
    const mdlUserId =
        mdlUidOverride ||
        session.user.mydigilearn_user_id ||
        jar.get("mydigilearn-user-id")?.value ||
        null;

    const conn = await db.getConnection();
    try {
        // 1) Ambil attempt TERBARU & hitung total = penjumlahan 5 komponen
        const [prow] = await conn.query(
            `
            SELECT
                id,
                COALESCE(prospecting_and_profiling_score,0) +
                COALESCE(rapport_score,0) +
                COALESCE(probing_score,0) +
                COALESCE(solution_score,0) +
                COALESCE(objection_and_closing_score,0) AS total_score
            FROM players
            WHERE user_id=? AND event_tag=? AND elearning_id=? AND (elearning_type <=> ?)
            ORDER BY last_update DESC, id DESC
            LIMIT 1
            `,
            [userId, event_tag, elearning_id, elearning_type || null]
        );

        const computedScore = prow?.[0]?.total_score ?? null;
        if (computedScore == null) {
            return Response.json({ ok: false, message: "Belum ada attempt di players untuk konteks ini" }, { status: 404 });
        }

        // 2) (opsional tapi disarankan) sinkronkan last_score di attempt terbaru agar konsisten
        await conn.query(`UPDATE players SET last_score = ? WHERE id = ?`, [computedScore, prow[0].id]);

        // 3) upsert best score
        await conn.query(
            `
            INSERT INTO user_scores (user_id, event_tag, elearning_id, elearning_type, score)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
            score = GREATEST(score, VALUES(score)),
            timestamp = CURRENT_TIMESTAMP
            `,
            [userId, event_tag, elearning_id, elearning_type || "", computedScore]
        );

        // 4) (opsional) push ke MDL
        let mdl = null;
        if (AUTO_PUSH && mdlUserId) {
            mdl = await pushToMDL({
                event_tag,
                elearning_id,
                elearning_type: elearning_type || "",
                mdl_user_id: mdlUserId,
                score: computedScore, // kirim hasil penjumlahan
            });
        }

        return Response.json(
            { ok: true, saved: { score: computedScore }, mdl, mdl_user_id: mdlUserId },
            { status: 200 }
        );
    } catch (e) {
        console.error("POST /api/scores/submit error:", e);
        return Response.json({ ok: false, message: "Internal error" }, { status: 500 });
    } finally {
        conn.release();
    }
}
