// app/api/admin/scores/push/route.js
import { db } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

export const dynamic = "force-dynamic";

async function pushScoreToMDL({ token, eventTag, elearningId, elearningType, userId, score }) {
    const base = process.env.MDL_BASE_URL;
    if (!base) return { ok: false, message: "MDL_BASE_URL missing" };
    if (!token) return { ok: false, message: "MDL access token missing" };

    const url = `${base}/external/mycoon/score`;
    const payload = {
        event_tag: eventTag,
        elearning_id: Number(elearningId),
        elearning_type: elearningType || "",
        user_id: Number(userId),
        score: Number(score) || 0,
    };

    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
    });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { ok: res.ok, status: res.status, data };
}

export async function POST(req) {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "admin") {
        return Response.json({ ok: false, message: "Forbidden" }, { status: 403 });
    }

    const { userId, eventTag, elearningId, elearningType = "", source = "best", score, access_token } =
        await req.json().catch(() => ({}));

    if (!userId || !eventTag || !elearningId) {
        return Response.json({ ok: false, message: "Missing userId/eventTag/elearningId" }, { status: 400 });
    }

    const conn = await db.getConnection();
    try {
        // 1) Ambil token MDL user (butuh kolom users.mdl_token; kalau belum ada, pakai override)
        const [urows] = await conn.query(
            `SELECT id, email, name, mdl_token FROM users WHERE id = ?`,
            [Number(userId)]
        );
        if (!urows.length) {
            return Response.json({ ok: false, message: "User not found" }, { status: 404 });
        }
        const user = urows[0];
        const token = access_token || user.mdl_token || null;

        // 2) Tentukan skor yang akan dipush
        let finalScore = null;

        if (typeof score === "number") {
            finalScore = score;
        } else if (source === "latest") {
            const [prow] = await conn.query(
                `
        SELECT last_score
        FROM players
        WHERE user_id=? AND event_tag=? AND elearning_id=? AND (elearning_type <=> ?)
        ORDER BY last_update DESC, id DESC
        LIMIT 1
        `,
                [userId, eventTag, String(elearningId), elearningType || null]
            );
            finalScore = prow?.[0]?.last_score ?? null;
        } else { // "best" (default)
            const [srow] = await conn.query(
                `
        SELECT score
        FROM user_scores
        WHERE user_id=? AND event_tag=? AND elearning_id=? AND elearning_type=?
        LIMIT 1
        `,
                [userId, eventTag, String(elearningId), elearningType || ""]
            );
            finalScore = srow?.[0]?.score ?? null;
        }

        if (finalScore == null) {
            return Response.json({ ok: false, message: "Score not found for given source/filters" }, { status: 404 });
        }

        // 3) Push ke MDL
        const result = await pushScoreToMDL({
            token,
            eventTag,
            elearningId,
            elearningType,
            userId,
            score: finalScore,
        });

        if (!result.ok) {
            return Response.json({ ok: false, source, pushedScore: finalScore, result }, { status: 502 });
        }

        return Response.json({
            ok: true,
            source,
            pushedScore: finalScore,
            user: { id: user.id, name: user.name, email: user.email },
            mdl: result
        }, { status: 200 });

    } catch (e) {
        console.error("admin push error:", e);
        return Response.json({ ok: false, message: "Internal error" }, { status: 500 });
    } finally {
        conn.release();
    }
}
