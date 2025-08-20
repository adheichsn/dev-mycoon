import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jwtVerify } from "jose";

const SECRET = new TextEncoder().encode(process.env.JWT_SECRET);
const ISSUER = process.env.ELEARNING_TOKEN_ISSUER || "mydigilearn";
const AUDIENCE = process.env.ELEARNING_TOKEN_AUDIENCE || "smarteye";

async function verifyToken(token) {
    try {
        const { payload } = await jwtVerify(token, SECRET, { issuer: ISSUER, audience: AUDIENCE });
        return payload; // diharapkan ada id/sub/email/role
    } catch {
        return null;
    }
}

function parseScore(v) {
    if (v == null) return null;
    const n = Number(String(v).trim().replace(",", "."));
    return Number.isFinite(n) ? n : null;
}

async function saveEvent({ userId, eventTag, score, elearnId, elearnType, externalRole, source = "unity" }) {
    const safeEventTag = String(eventTag).slice(0, 255);
    const safeElearnId = elearnId != null ? String(elearnId).slice(0, 100) : null;     // ← boleh null
    const safeElearnType = elearnType ? String(elearnType).slice(0, 100) : null;         // ← boleh null

    await db.query(
        `
      INSERT INTO elearning_events
        (user_id, event_tag, score, elearning_id, elearning_type, external_role, source, created_at)
      VALUES
        (?, ?, ?, ?, ?, ?, ?, NOW())
    `,
        [userId, safeEventTag, score, safeElearnId, safeElearnType, externalRole || null, source]
    );
}

/** GET: cocok untuk dipanggil dari URL/link/Unity
 *  Query params:
 *    token (JWT), event-tag, elearning-id? (opsional), elearning-type? (opsional), score? (opsional)
 */
export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);

        const token = searchParams.get("token");
        const eventTag = searchParams.get("event-tag");
        const elearnId = searchParams.get("elearning-id");   // opsional
        const elearnType = searchParams.get("elearning-type"); // opsional
        const score = parseScore(searchParams.get("score"));

        if (!token || !eventTag) {
            return NextResponse.json({ error: "Missing params" }, { status: 400 });
        }

        const payload = await verifyToken(token);
        if (!payload) {
            return NextResponse.json({ error: "Invalid token" }, { status: 401 });
        }

        // identitas user dari token
        let userId = payload.id || payload.sub || null;
        const emailFromToken = payload.email || null;
        const externalRole = payload.role || null;

        if (!userId && emailFromToken) {
            const [u] = await db.query("SELECT id FROM users WHERE email = ?", [emailFromToken]);
            if (!u?.length) return NextResponse.json({ error: "User not found" }, { status: 404 });
            userId = u[0].id;
        }
        if (!userId) {
            return NextResponse.json({ error: "Token must contain user id or email" }, { status: 400 });
        }

        await saveEvent({
            userId,
            eventTag,
            score,
            elearnId,        // boleh null → tetap disimpan & terbaca jika VIEW null-safe
            elearnType,      // boleh null
            externalRole,
        });

        return NextResponse.json({
            ok: true,
            saved: {
                user_id: userId,
                event_tag: String(eventTag).slice(0, 255),
                score,
                elearning_id: elearnId ?? null,
                elearning_type: elearnType ?? null,
                external_role: externalRole ?? null
            }
        });
    } catch (e) {
        console.error("track GET error:", e);
        return NextResponse.json({ error: "Internal error" }, { status: 500 });
    }
}

/** POST: enak buat dipanggil dari FE/engine dengan body JSON
 *  Body JSON:
 *    { token, eventTag, elearningId?, elearningType?, score? }
 */
export async function POST(req) {
    try {
        const body = await req.json().catch(() => ({}));
        const token = body?.token;
        const eventTag = body?.eventTag;
        const elearnId = body?.elearningId;    // opsional
        const elearnType = body?.elearningType;  // opsional
        const score = parseScore(body?.score);

        if (!token || !eventTag) {
            return NextResponse.json({ error: "Missing params" }, { status: 400 });
        }

        const payload = await verifyToken(token);
        if (!payload) {
            return NextResponse.json({ error: "Invalid token" }, { status: 401 });
        }

        let userId = payload.id || payload.sub || null;
        const emailFromToken = payload.email || null;
        const externalRole = payload.role || null;

        if (!userId && emailFromToken) {
            const [u] = await db.query("SELECT id FROM users WHERE email = ?", [emailFromToken]);
            if (!u?.length) return NextResponse.json({ error: "User not found" }, { status: 404 });
            userId = u[0].id;
        }
        if (!userId) {
            return NextResponse.json({ error: "Token must contain user id or email" }, { status: 400 });
        }

        await saveEvent({
            userId,
            eventTag,
            score,
            elearnId,
            elearnType,
            externalRole,
        });

        return NextResponse.json({
            ok: true,
            saved: {
                user_id: userId,
                event_tag: String(eventTag).slice(0, 255),
                score,
                elearning_id: elearnId ?? null,
                elearning_type: elearnType ?? null,
                external_role: externalRole ?? null
            }
        });
    } catch (e) {
        console.error("track POST error:", e);
        return NextResponse.json({ error: "Internal error" }, { status: 500 });
    }
}
