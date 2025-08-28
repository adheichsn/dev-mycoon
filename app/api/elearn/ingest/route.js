import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

async function resolveUserIdFromToken(token) {
    if (!token) return null;
    try {
        const { payload } = await jwtVerify(token, new TextEncoder().encode(SECRET));
        return payload?.id ?? null;
    } catch {
        return null;
    }
}

function toNumberOrNull(v) {
    if (v == null) return null;
    const n = Number(String(v).trim().replace(",", "."));
    return Number.isFinite(n) ? n : null;
}

export async function POST(req) {
    try {
        const { searchParams } = new URL(req.url);

        // Ambil JWT dari Authorization: Bearer <token> atau ?token=
        const auth = req.headers.get("authorization") || "";
        const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.split(" ")[1] : null;
        const token = bearer || searchParams.get("token");
        const userId = await resolveUserIdFromToken(token);
        if (!userId) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

        // Audit info
        const userAgent = req.headers.get("user-agent") || null;
        const fwdFor = req.headers.get("x-forwarded-for");
        const ipAddress = (fwdFor?.split(",")[0] || req.headers.get("x-real-ip") || null);
        const rawQuery = searchParams.toString();

        // Payload
        const body = await req.json().catch(() => ({}));
        const mode = (body.mode || searchParams.get("mode") || "start").toString();

        const eventTag = body.eventTag ?? searchParams.get("event-tag") ?? null;
        const elearningId = body.elearningId ?? searchParams.get("elearning-id") ?? null;
        const elearningType = body.elearningType ?? searchParams.get("elearning-type") ?? null;
        const callbackUrl = body.callbackUrl ?? searchParams.get("callbackUrl") ?? null;
        const score = toNumberOrNull(body.score ?? searchParams.get("score"));
        const step = (body.step ?? searchParams.get("step") ?? "").toString() || (mode === "final" ? "finalize" : mode);

        let attemptId = body.attemptId ?? searchParams.get("attempt-id") ?? null;
        if (attemptId != null) attemptId = Number(attemptId);

        // START: buat attempt + event login (sekali saat halaman /simulation dibuka)
        if (mode === "start" && !attemptId) {
            const progressPayload = {
                step: "sso-login",
                context: { eventTag, elearningId, elearningType, callbackUrl },
                request: { userAgent, ipAddress, rawQuery }
            };
            const [resAttempt] = await db.execute(
                `INSERT INTO elearning_attempts
           (user_id, event_tag, elearning_id, elearning_type, status, progress, heartbeat_at)
         VALUES (?, ?, ?, ?, 'active', ?, NOW())`,
                [userId, eventTag, elearningId, elearningType, JSON.stringify(progressPayload)]
            );
            attemptId = resAttempt?.insertId || null;

            await db.execute(
                `INSERT INTO elearning_events
           (user_id, attempt_id, event_tag, elearning_id, elearning_type, event_kind, step, score, source, created_at)
         VALUES (?, ?, ?, ?, ?, 'progress', 'login', NULL, 'unity', NOW())`,
                [userId, attemptId, eventTag, elearningId, elearningType]
            );

            return NextResponse.json({ success: true, attemptId }, { status: 201 });
        }

        // selain start harus ada attemptId
        if (!attemptId) {
            return NextResponse.json({ message: "attemptId is required for this mode" }, { status: 400 });
        }

        if (mode === "heartbeat") {
            await db.execute(`UPDATE elearning_attempts SET heartbeat_at = NOW() WHERE id = ? AND user_id = ?`, [attemptId, userId]);
            await db.execute(
                `INSERT INTO elearning_events (user_id, attempt_id, event_kind, step, source, created_at)
         VALUES (?, ?, 'progress', 'heartbeat', 'unity', NOW())`,
                [userId, attemptId]
            );
            return NextResponse.json({ success: true, attemptId });
        }

        if (mode === "progress") {
            await db.execute(
                `INSERT INTO elearning_events
                    (user_id, attempt_id, event_tag, elearning_id, elearning_type, event_kind, step, score, source, created_at)
                    VALUES (?, ?, ?, ?, ?, 'progress', ?, NULL, 'unity', NOW())`,
                [userId, attemptId, eventTag, elearningId, elearningType, step || 'progress']
            );
            return NextResponse.json({ success: true, attemptId });
        }

        if (mode === "final") {
            await db.execute(
                `INSERT INTO elearning_events
           (user_id, attempt_id, event_tag, elearning_id, elearning_type, event_kind, step, score, source, created_at)
         VALUES (?, ?, ?, ?, ?, 'final', ?, ?, 'unity', NOW())`,
                [userId, attemptId, eventTag, elearningId, elearningType, step || 'finalize', score]
            );
            await db.execute(`UPDATE elearning_attempts SET submitted_at = NOW(), status = 'submitted' WHERE id = ? AND user_id = ?`, [attemptId, userId]);
            return NextResponse.json({ success: true, attemptId, finalScore: score });
        }

        return NextResponse.json({ message: "Unknown mode" }, { status: 400 });
    } catch (err) {
        console.error("ingest error:", err);
        return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
    }
}
