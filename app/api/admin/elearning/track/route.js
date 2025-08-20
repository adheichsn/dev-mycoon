import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jwtVerify } from "jose";

const SECRET = new TextEncoder().encode(process.env.JWT_SECRET);
const ISSUER = process.env.ELEARNING_TOKEN_ISSUER || "mydigilearn";
const AUDIENCE = process.env.ELEARNING_TOKEN_AUDIENCE || "smarteye";

async function verifyToken(token) {
    try {
        const { payload } = await jwtVerify(token, SECRET, { issuer: ISSUER, audience: AUDIENCE });
        return payload;
    } catch {
        return null;
    }
}

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);

        const token = searchParams.get("token");
        const eventTag = searchParams.get("event-tag");
        const elearnId = searchParams.get("elearning-id");
        const elearnType = searchParams.get("elearning-type");
        const scoreRaw = searchParams.get("score");

        if (!token || !eventTag || !elearnId) {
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

        // parse score (opsional)
        let score = null;
        if (scoreRaw != null && String(scoreRaw).trim() !== "") {
            const n = Number(scoreRaw);
            if (Number.isFinite(n)) score = n;
        }

        // sanitasi ringan
        const safeEventTag = String(eventTag).slice(0, 255);
        const safeElearnId = String(elearnId).slice(0, 100);
        const safeElearnType = elearnType ? String(elearnType).slice(0, 100) : null;

        // simpan event
        await db.query(
            `
                INSERT INTO elearning_events
                (user_id, event_tag, score, elearning_id, elearning_type, external_role, source, created_at)
                VALUES
                (?, ?, ?, ?, ?, ?, 'unity', NOW())
            `,
            [userId, safeEventTag, score, safeElearnId, safeElearnType, externalRole]
        );

        return NextResponse.json({
            ok: true,
            saved: {
                user_id: userId,
                event_tag: safeEventTag,
                score,
                elearning_id: safeElearnId,
                elearning_type: safeElearnType,
                external_role: externalRole
            }
        });
    } catch (e) {
        console.error("track error:", e);
        return NextResponse.json({ error: "Internal error" }, { status: 500 });
    }
}
