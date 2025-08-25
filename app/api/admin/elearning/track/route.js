import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jwtVerify } from "jose";

// Pakai JWT_SECRET untuk token elearning
const SECRET_ELEARN = new TextEncoder().encode(process.env.JWT_SECRET);

// Fallback: jika token ternyata token session NextAuth
const SECRET_NEXTAUTH = process.env.NEXTAUTH_SECRET
    ? new TextEncoder().encode(process.env.NEXTAUTH_SECRET)
    : null;

async function verifyWith(secret, token, opts = {}) {
    try {
        const { payload } = await jwtVerify(token, secret, opts);
        return payload;
    } catch {
        return null;
    }
}

// Token kamu polos (tanpa iss/aud) → cukup cek signature saja
async function verifyTokenSmart(token) {
    let p = await verifyWith(SECRET_ELEARN, token);
    if (p) return p;
    if (SECRET_NEXTAUTH) {
        p = await verifyWith(SECRET_NEXTAUTH, token);
        if (p) return p;
    }
    return null;
}

function parseScore(v) {
    if (v == null) return null;
    const n = Number(String(v).trim().replace(",", "."));
    return Number.isFinite(n) ? n : null;
}

function getIncomingToken(req, searchParams, body) {
    const fromBody = body?.token;
    const fromQuery = searchParams.get("token");
    const auth = req.headers.get("authorization");
    const fromHeader = auth && auth.startsWith("Bearer ") ? auth.slice(7) : null;
    return fromBody || fromQuery || fromHeader || null;
}

// helper: konversi ke integer kalau valid
function toIntOrNull(v) {
    if (v == null) return null;
    if (typeof v === "number" && Number.isInteger(v)) return v;
    if (typeof v === "string" && /^\d+$/.test(v)) return parseInt(v, 10);
    return null;
}

// Resolve userId: paksa integer, kalau tidak → cari berdasarkan email
async function resolveUserIdFromPayload(payload) {
    const raw = payload?.id ?? payload?.sub ?? null;
    const emailClaim = payload?.email ?? null;

    // 1) kalau id/sub numerik → pakai langsung
    let userId = toIntOrNull(raw);
    if (userId) return userId;

    // 2) kalau sub berupa email → gunakan; kalau tidak ada, pakai email claim
    let email = null;
    if (typeof raw === "string" && raw.includes("@")) {
        email = raw;
    } else if (emailClaim) {
        email = emailClaim;
    }

    if (email) {
        const [u] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
        if (u?.length) return u[0].id;
        return null; // user tidak ditemukan
    }

    return null;
}

async function saveEvent({ userId, eventTag, score, elearnId, elearnType, externalRole, source = "unity" }) {
    const safeEventTag = String(eventTag).slice(0, 255);
    const safeElearnId = elearnId != null ? String(elearnId).slice(0, 100) : null;
    const safeElearnType = elearnType ? String(elearnType).slice(0, 100) : null;

    try {
        await db.query(
            `
        INSERT INTO elearning_events
          (user_id, event_tag, score, elearning_id, elearning_type, external_role, source, created_at)
        VALUES
          (?, ?, ?, ?, ?, ?, ?, NOW())
      `,
            [userId, safeEventTag, score, safeElearnId, safeElearnType, externalRole || null, source]
        );
    } catch (e) {
        console.error("❌ saveEvent failed", {
            userId,
            eventTag: safeEventTag,
            score,
            elearnId: safeElearnId,
            elearnType: safeElearnType,
            externalRole,
            source,
            err: e?.message,
        });
        throw e;
    }
}

// GET: cocok dari URL/link/Unity
export async function GET(req) {
    const t0 = Date.now();
    try {
        const { searchParams } = new URL(req.url);

        let eventTag = searchParams.get("event-tag");
        const stage = searchParams.get("stage"); // opsional → kalau ada: tag = `${tag}:${stage}`
        const elearnId = searchParams.get("elearning-id"); // opsional
        const elearnType = searchParams.get("elearning-type"); // opsional
        const score = parseScore(searchParams.get("score"));

        if (!eventTag || !String(eventTag).trim()) {
            return NextResponse.json({ error: "Missing event-tag" }, { status: 400 });
        }
        if (stage) {
            eventTag = `${String(eventTag).slice(0, 200)}:${String(stage).slice(0, 50)}`;
        }

        const token = getIncomingToken(req, searchParams, null);
        if (!token) {
            return NextResponse.json({ error: "Missing token" }, { status: 400 });
        }

        const payload = await verifyTokenSmart(token);
        if (!payload) {
            return NextResponse.json({ error: "Invalid token" }, { status: 401 });
        }

        const externalRole = payload?.role || null;
        const userId = await resolveUserIdFromPayload(payload);

        if (!userId) {
            return NextResponse.json(
                { error: "Token must contain numeric user id or a resolvable email in sub/email" },
                { status: 400 }
            );
        }

        await saveEvent({ userId, eventTag, score, elearnId, elearnType, externalRole });

        return NextResponse.json({
            ok: true,
            saved: {
                user_id: userId,
                event_tag: eventTag,
                score,
                elearning_id: elearnId ?? null,
                elearning_type: elearnType ?? null,
                external_role: externalRole ?? null,
            },
            ms: Date.now() - t0,
        });
    } catch (e) {
        console.error("track GET error:", e);
        return NextResponse.json({ error: "Internal error" }, { status: 500 });
    }
}

// POST: enak dari FE/engine body JSON
export async function POST(req) {
    const t0 = Date.now();
    try {
        const url = new URL(req.url);
        const { searchParams } = url;
        const body = await req.json().catch(() => ({}));

        let eventTag = body?.eventTag ?? searchParams.get("event-tag");
        const stage = body?.stage ?? searchParams.get("stage");
        const elearnId = body?.elearningId ?? body?.elearnId ?? searchParams.get("elearning-id");
        const elearnType = body?.elearningType ?? body?.elearnType ?? searchParams.get("elearning-type");
        const score = parseScore(body?.score ?? searchParams.get("score"));

        if (!eventTag || !String(eventTag).trim()) {
            return NextResponse.json({ error: "Missing eventTag" }, { status: 400 });
        }
        if (stage) {
            eventTag = `${String(eventTag).slice(0, 200)}:${String(stage).slice(0, 50)}`;
        }

        const token = getIncomingToken(req, searchParams, body);
        if (!token) {
            return NextResponse.json({ error: "Missing token" }, { status: 400 });
        }

        const payload = await verifyTokenSmart(token);
        if (!payload) {
            return NextResponse.json({ error: "Invalid token" }, { status: 401 });
        }

        const externalRole = payload?.role || null;
        const userId = await resolveUserIdFromPayload(payload);

        if (!userId) {
            return NextResponse.json(
                { error: "Token must contain numeric user id or a resolvable email in sub/email" },
                { status: 400 }
            );
        }

        await saveEvent({ userId, eventTag, score, elearnId, elearnType, externalRole });

        return NextResponse.json({
            ok: true,
            saved: {
                user_id: userId,
                event_tag: eventTag,
                score,
                elearning_id: elearnId ?? null,
                elearning_type: elearnType ?? null,
                external_role: externalRole ?? null,
            },
            ms: Date.now() - t0,
        });
    } catch (e) {
        console.error("track POST error:", e);
        return NextResponse.json({ error: "Internal error" }, { status: 500 });
    }
}
