import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import jwt from "jsonwebtoken";

export const dynamic = "force-dynamic";

/** ===== ENV (push ke MDL via service token) ===== */
const API_BASE = process.env.MDL_BASE_URL || process.env.SSO_API_BASE_URL || "";
const API_TOKEN = process.env.MDL_API_TOKEN || process.env.EXTERNAL_API_TOKEN || "";
const SECRET = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET || "";

/** utils */
const toInt = (v, d = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.trunc(n) : d;
};

/** kirim skor ke MDL: kirim dua field (user_id & mdl_user_id) */
async function pushScoreToMDL({ event_tag, elearning_id, elearning_type, mdl_user_id, score }) {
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
        if (res.ok && (json?.success === true || json?.status_code === 200)) {
            return { ok: true, status: res.status, url, data: json };
        }
        if (res.status !== 404) return { ok: false, status: res.status, url, data: json };
    }
    return { ok: false, status: 404, data: { message: "all paths not found" } };
}

/** ambil user dari Session atau Authorization: Bearer <internalToken> */
async function getUserFromSessionOrBearer(req) {
    // 1) coba session NextAuth (normal)
    const session = await getServerSession(authOptions);
    if (session?.user?.id) {
        return {
            id: Number(session.user.id),
            email: session.user.email || null,
            mdl_uid: session.user.mydigilearn_user_id || null,
        };
    }

    // 2) fallback: Authorization: Bearer <internal JWT> (dari /api/auth/sso-login)
    const auth = req.headers.get("authorization");
    if (auth?.startsWith("Bearer ")) {
        const token = auth.slice(7).trim();
        try {
            const decoded = jwt.verify(token, SECRET);
            return {
                id: Number(decoded.id),
                email: decoded.email || null,
                mdl_uid: decoded.mydigilearn_user_id || null,
            };
        } catch {
        }
    }

    return null;
}

export async function POST(req) {
    /** ===== auth ===== */
    const user = await getUserFromSessionOrBearer(req);
    if (!user?.id) {
        return Response.json({ ok: false, message: "Unauthorized" }, { status: 401 });
    }

    /** ===== body ===== */
    const b = await req.json().catch(() => ({}));

    // 5 komponen skor → hitung total
    const p = toInt(b?.prospectingAndProfilingScore);
    const r = toInt(b?.rapportScore);
    const pr = toInt(b?.probingScore);
    const s = toInt(b?.solutionScore);
    const o = toInt(b?.objectionAndClosingScore);
    const computedTotal = p + r + pr + s + o;

    // data tambahan (opsional)
    const scenario_json = b?.scenarioData ? JSON.stringify(b.scenarioData) : null;
    const last_stage = b?.lastStage ?? null;
    const game_stage_progress = b?.gameStageProgress ?? null;
    const target_company_selected = b?.targetCompanySelected ?? null;
    const ivca_company_result = b?.ivcaCompanyResult ?? null;

    /** ===== context resolve: body → cookie → last attempt → users table ===== */
    const jar = await cookies();
    let event_tag = (b?.eventTag ?? jar.get("event-tag")?.value ?? "").trim();
    let elearning_id = String(b?.elearningId ?? (jar.get("elearning-id")?.value ?? "")).trim();
    let elearning_type = (b?.elearningType ?? jar.get("elearning-type")?.value ?? "").trim();

    let mdl_user_id =
        b?.mdl_user_id ??
        b?.mydigilearn_user_id ??
        b?.["mydigilearn-user-id"] ??
        user.mdl_uid ??
        (jar.get("mydigilearn-user-id")?.value ?? null);

    const conn = await db.getConnection();
    try {
        // pastikan user ada & ambil UID dari users bila masih belum
        const [urows] = await conn.query(
            `SELECT id, mydigilearn_user_id FROM users WHERE id = ? LIMIT 1`,
            [user.id]
        );
        if (!urows.length) {
            return Response.json({ ok: false, message: "User not found" }, { status: 404 });
        }
        if (!mdl_user_id) mdl_user_id = urows[0].mydigilearn_user_id || null;

        // isi context dari attempt terakhir kalau masih kosong
        if (!event_tag || !elearning_id) {
            const [last] = await conn.query(
                `SELECT event_tag, elearning_id, elearning_type
                FROM players
                WHERE user_id = ?
                ORDER BY last_update DESC, id DESC
                LIMIT 1`,
                [user.id]
            );
            if (last?.length) {
                event_tag = event_tag || last[0].event_tag || "";
                elearning_id = elearning_id || last[0].elearning_id || "";
                elearning_type = elearning_type || (last[0].elearning_type || "");
            }
        }

        if (!event_tag || !elearning_id) {
            return Response.json(
                { ok: false, message: "Missing eventTag/elearningId (no cookie/body/history)" },
                { status: 400 }
            );
        }

        await conn.beginTransaction();

        /** 1) INSERT attempt ke players (ikut simpan mdl_user_id & last_score = total) */
        const [ins] = await conn.query(
            `
            INSERT INTO players (
            user_id, mdl_user_id,
            event_tag, elearning_id, elearning_type,
            game_stage_progress, target_company_selected, ivca_company_result,
            prospecting_and_profiling_score, rapport_score, probing_score, solution_score, objection_and_closing_score,
            scenario_json, last_stage, last_score, last_update
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
            `,
            [
                user.id, mdl_user_id,
                event_tag, elearning_id, elearning_type || null,
                game_stage_progress, target_company_selected, ivca_company_result,
                p, r, pr, s, o,
                scenario_json, last_stage, computedTotal,
            ]
        );
        const playerId = ins.insertId;

        /** 2) UPSERT best score */
        await conn.query(
            `
            INSERT INTO user_scores (user_id, event_tag, elearning_id, elearning_type, score, timestamp)
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON DUPLICATE KEY UPDATE
                score = GREATEST(score, VALUES(score)),
                timestamp = CURRENT_TIMESTAMP
            `,
            [user.id, event_tag, elearning_id, elearning_type || "", computedTotal]
        );

        await conn.commit();

        /** 3) Push ke MDL (jika punya mdl_user_id) */
        let mdl = null;
        if (mdl_user_id) {
            mdl = await pushScoreToMDL({
                event_tag,
                elearning_id,
                elearning_type,
                mdl_user_id,
                score: computedTotal,
            });
        }

        return Response.json(
            {
                ok: true,
                playerId,
                saved: {
                    user_id: user.id,
                    mdl_user_id,
                    event_tag,
                    elearning_id,
                    elearning_type: elearning_type || "",
                    score: computedTotal,
                },
                mdl,
            },
            { status: 201 }
        );
    } catch (e) {
        try { await conn.rollback(); } catch { }
        console.error("POST /api/player error:", e);
        return Response.json({ ok: false, message: "Internal error" }, { status: 500 });
    } finally {
        conn.release();
    }
}
