import { db } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

export const dynamic = "force-dynamic";

const API_BASE = process.env.MDL_BASE_URL || process.env.SSO_API_BASE_URL || "";
const API_TOKEN = process.env.MDL_API_TOKEN || process.env.EXTERNAL_API_TOKEN || "";

async function pushScoreToMDL({ eventTag, elearningId, elearningType, mdlUserId, score }) {
    if (!API_BASE || !API_TOKEN) return { ok: false, message: "MDL config missing" };

    const urls = [
        `${API_BASE}/external/mycoon/score`,
        `${API_BASE}/v1/external/mycoon/score`,
    ];

    const payload = {
        event_tag: eventTag,
        elearning_id: String(elearningId),
        elearning_type: elearningType || "",
        user_id: mdlUserId,
        mdl_user_id: mdlUserId,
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

export async function POST(req) {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "admin") {
        return Response.json({ ok: false, message: "Forbidden" }, { status: 403 });
    }

    const {
        userId, eventTag, elearningId, elearningType = "",
        source = "best", score,
        mdl_user_id, mydigilearn_user_id, "mydigilearn-user-id": mdlUidKebab
    } = await req.json().catch(() => ({}));

    if (!userId || !eventTag || !elearningId) {
        return Response.json({ ok: false, message: "Missing userId/eventTag/elearningId" }, { status: 400 });
    }

    const conn = await db.getConnection();
    try {
        const [urows] = await conn.query(
            `SELECT id, email, name, mydigilearn_user_id FROM users WHERE id = ?`,
            [Number(userId)]
        );
        if (!urows.length) return Response.json({ ok: false, message: "User not found" }, { status: 404 });

        const user = urows[0];
        const mdlUserId = mdl_user_id ?? mydigilearn_user_id ?? mdlUidKebab ?? user.mydigilearn_user_id ?? null;
        if (!mdlUserId) {
            return Response.json({ ok: false, message: "User has no mydigilearn_user_id" }, { status: 400 });
        }

        let finalScore = null;
        if (typeof score === "number") {
            finalScore = score;
        } else if (source === "latest" || source === "computed") {
            const [prow] = await conn.query(
                `
        SELECT
          ${source === "computed"
                    ? `
            COALESCE(prospecting_and_profiling_score,0) +
            COALESCE(rapport_score,0) +
            COALESCE(probing_score,0) +
            COALESCE(solution_score,0) +
            COALESCE(objection_and_closing_score,0)
            `
                    : `last_score`
                } AS last_score
        FROM players
        WHERE user_id=? AND event_tag=? AND elearning_id=? AND (elearning_type <=> ?)
          AND JSON_EXTRACT(COALESCE(scenario_json, JSON_OBJECT()), '$.summary.any_non_pretest_finished') IN (true, 1)
        ORDER BY last_update DESC, id DESC
        LIMIT 1
        `,
                [userId, eventTag, String(elearningId), elearningType || null]
            );
            finalScore = prow?.[0]?.last_score ?? null;
        } else { // "best"
            const [srow] = await conn.query(
                `SELECT score FROM user_scores
                WHERE user_id=? AND COALESCE(event_tag,'')=? AND COALESCE(elearning_id,'')=? AND COALESCE(elearning_type,'')=?
                LIMIT 1`,
                [userId, eventTag, String(elearningId), elearningType || ""]
            );
            finalScore = srow?.[0]?.score ?? null;
        }

        if (finalScore == null) {
            return Response.json({ ok: false, message: "Score not found for given source/filters" }, { status: 404 });
        }

        const result = await pushScoreToMDL({
            eventTag, elearningId, elearningType, mdlUserId, score: finalScore,
        });

        if (!result.ok) {
            return Response.json({ ok: false, source, pushedScore: finalScore, result }, { status: 502 });
        }

        return Response.json({
            ok: true,
            source,
            pushedScore: finalScore,
            user: { id: user.id, name: user.name, email: user.email },
            mdl: result,
        });
    } catch (e) {
        console.error("admin push error:", e);
        return Response.json({ ok: false, message: "Internal error" }, { status: 500 });
    } finally {
        conn.release();
    }
}
