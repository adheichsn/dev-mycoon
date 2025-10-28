// /app/api/player/route.js
import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import jwt from "jsonwebtoken";
import { pushMyCoonScore } from "@/lib/mdl";

export const dynamic = "force-dynamic";

// secret untuk verifikasi Bearer token custom
const SECRET =
    process.env.NEXTAUTH_SECRET ||
    process.env.JWT_SECRET ||
    "";

/** utils */
const toInt = (v, d = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.trunc(n) : d;
};

/** ambil user dari NextAuth session ATAU dari Authorization: Bearer <internal JWT> */
async function getUserFromSessionOrBearer(req) {
    // 1) coba NextAuth session
    const session = await getServerSession(authOptions);
    if (session?.user?.id) {
        return {
            id: Number(session.user.id),
            email: session.user.email || null,
            mdl_uid: session.user.mydigilearn_user_id || null,
        };
    }

    // 2) fallback Bearer token internal (hasil /api/auth/sso-login)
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
            // ignore
        }
    }

    return null;
}

export async function POST(req) {
    /** ===== auth ===== */
    const user = await getUserFromSessionOrBearer(req);
    if (!user?.id) {
        return Response.json(
            { ok: false, message: "Unauthorized" },
            { status: 401 }
        );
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

    // optional data
    const scenario_json = b?.scenarioData
        ? JSON.stringify(b.scenarioData)
        : null;
    const last_stage = b?.lastStage ?? null;
    const game_stage_progress = b?.gameStageProgress ?? null;
    const target_company_selected =
        b?.targetCompanySelected ?? null;
    const ivca_company_result =
        b?.ivcaCompanyResult ?? null;

    /** ===== resolve context dari body → cookie → last attempt → users table ===== */
    const jar = await cookies();
    let event_tag = (
        b?.eventTag ??
        jar.get("event-tag")?.value ??
        ""
    ).trim();
    let elearning_id = String(
        b?.elearningId ?? jar.get("elearning-id")?.value ?? ""
    ).trim();
    let elearning_type = (
        b?.elearningType ??
        jar.get("elearning-type")?.value ??
        ""
    ).trim();

    let mdl_user_id =
        b?.mdl_user_id ??
        b?.mydigilearn_user_id ??
        b?.["mydigilearn-user-id"] ??
        user.mdl_uid ??
        (jar.get("mydigilearn-user-id")?.value ?? null);

    const conn = await db.getConnection();
    try {
        // Pastikan user exist dan ambil mydigilearn_user_id dari tabel users kalau belum
        const [urows] = await conn.query(
            `SELECT id, mydigilearn_user_id FROM users WHERE id = ? LIMIT 1`,
            [user.id]
        );
        if (!urows.length) {
            return Response.json(
                { ok: false, message: "User not found" },
                { status: 404 }
            );
        }
        if (!mdl_user_id)
            mdl_user_id = urows[0].mydigilearn_user_id || null;

        // Ambil context dari attempt terakhir kalau body/cookie belum punya
        if (!event_tag || !elearning_id) {
            const [last] = await conn.query(
                `
        SELECT event_tag, elearning_id, elearning_type
        FROM players
        WHERE user_id = ?
        ORDER BY last_update DESC, id DESC
        LIMIT 1
        `,
                [user.id]
            );
            if (last?.length) {
                event_tag = event_tag || last[0].event_tag || "";
                elearning_id =
                    elearning_id || last[0].elearning_id || "";
                elearning_type =
                    elearning_type ||
                    (last[0].elearning_type || "");
            }
        }

        if (!event_tag || !elearning_id) {
            return Response.json(
                {
                    ok: false,
                    message:
                        "Missing eventTag/elearningId (no cookie/body/history)",
                },
                { status: 400 }
            );
        }

        await conn.beginTransaction();

        /** 1) INSERT attempt ke players */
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
                user.id,
                mdl_user_id,
                event_tag,
                elearning_id,
                elearning_type || null,
                game_stage_progress,
                target_company_selected,
                ivca_company_result,
                p,
                r,
                pr,
                s,
                o,
                scenario_json,
                last_stage,
                computedTotal,
            ]
        );
        const playerId = ins.insertId;

        /** 2) UPSERT best score ke user_scores */
        await conn.query(
            `
      INSERT INTO user_scores (
        user_id, event_tag, elearning_id, elearning_type, score, timestamp
      )
      VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON DUPLICATE KEY UPDATE
        score = GREATEST(score, VALUES(score)),
        timestamp = CURRENT_TIMESTAMP
      `,
            [
                user.id,
                event_tag,
                elearning_id,
                elearning_type || "",
                computedTotal,
            ]
        );

        await conn.commit();

        /** 3) Push ke MDL (kalau punya mdl_user_id / mydigilearn_user_id) */
        let mdl = null;
        if (mdl_user_id) {
            mdl = await pushMyCoonScore({
                event_tag,
                elearning_id,
                elearning_type,
                user_id: user.id,       // myCoon user id
                mdl_user_id,            // mydigilearn_user_id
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
        try {
            await conn.rollback();
        } catch { }
        console.error("POST /api/player error:", e);
        return Response.json(
            { ok: false, message: "Internal error" },
            { status: 500 }
        );
    } finally {
        conn.release();
    }
}
