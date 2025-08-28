import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) return parseInt(slug, 10);
    try {
        const { payload } = await jwtVerify(slug, new TextEncoder().encode(SECRET));
        return payload?.id ?? null;
    } catch { return null; }
}

export async function GET(_, props) {
    const { slug } = await props.params;
    const userId = await resolveUserId(slug);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        // Ambil attempt TERBARU user (kalau ada)
        const [attRows] = await db.execute(
            `SELECT id, user_id, event_tag, elearning_id, elearning_type,
              status, progress, heartbeat_at, submitted_at, expires_at, created_at
       FROM elearning_attempts
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 1`,
            [userId]
        );

        if (!attRows.length) {
            // Fallback: kirim 20 event terakhir user (tanpa attempt)
            const [evRows] = await db.execute(
                `SELECT id AS event_id, attempt_id, event_tag, elearning_id, elearning_type,
                event_kind, step, score, external_role, source, created_at
         FROM elearning_events
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 20`,
                [userId]
            );

            const totalScore = evRows.reduce((a, e) => a + (Number(e.score) || 0), 0);

            return NextResponse.json({
                elearning: {
                    attemptId: null,
                    attempt: null,
                    context: null,
                    events: evRows,
                    totalScore,
                }
            });
        }

        const att = attRows[0];
        let progress = null;
        try {
            progress = typeof att.progress === "string" ? JSON.parse(att.progress) : att.progress;
        } catch { }

        const [events] = await db.execute(
            `SELECT id AS event_id, event_kind, step, score, external_role,
              event_tag, elearning_id, elearning_type, source, created_at
       FROM elearning_events
       WHERE attempt_id = ?
       ORDER BY id ASC`,
            [att.id]
        );

        const totalScore = events.reduce((a, e) => a + (Number(e.score) || 0), 0);

        const ctx = progress?.context || {};
        const req = progress?.request || {};

        return NextResponse.json({
            elearning: {
                attemptId: att.id,
                attempt: {
                    status: att.status,
                    createdAt: att.created_at,
                    heartbeatAt: att.heartbeat_at,
                    submittedAt: att.submitted_at,
                    expiresAt: att.expires_at,
                    eventTag: att.event_tag,
                    elearningId: att.elearning_id,
                    elearningType: att.elearning_type,
                },
                context: {
                    eventTag: att.event_tag ?? ctx?.eventTag ?? null,
                    elearningId: att.elearning_id ?? ctx?.elearningId ?? null,
                    elearningType: att.elearning_type ?? ctx?.elearningType ?? null,
                    callbackUrl: ctx?.callbackUrl ?? null,
                    scoreParam: ctx?.scoreParam ?? null,
                    rawQuery: req?.rawQuery ?? null,
                    userAgent: req?.userAgent ?? null,
                    ipAddress: req?.ipAddress ?? null,
                },
                events,
                totalScore,
            }
        });
    } catch (e) {
        return NextResponse.json({ error: "Failed to load elearning context", detail: e.message }, { status: 500 });
    }
}
