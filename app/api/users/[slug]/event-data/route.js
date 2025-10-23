// /app/api/users/[slug]/event-data/route.js
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

/** Utils */
const isJwtLike = (s) => typeof s === "string" && s.split(".").length >= 3 && s.length > 20;
const norm = (s) => String(s ?? "").trim().toLowerCase();

function getLast(sp, k) {
    const all = sp.getAll(k);
    return all.length ? all[all.length - 1] : null;
}

/**
 * Cari user lokal dari klaim token apa pun (internal/MDL):
 * - validasi 'id' hanya jika memang ada di tabel users
 * - fallback mydigilearn_user_id → email → nik (case/space insensitive)
 */
async function findUserIdFromClaims(claims) {
    if (!claims || typeof claims !== "object") return null;

    // 1) Jika payload.id kebetulan memang users.id lokal dan ada di DB
    const rawId = claims.id;
    if (rawId && /^\d+$/.test(String(rawId))) {
        const [[exists]] = await db.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [Number(rawId)]);
        if (exists) return Number(exists.id);
    }

    // 2) mydigilearn_user_id
    const mdlUid =
        claims.mydigilearn_user_id ??
        claims["mydigilearn-user-id"] ??
        claims.mydigilearnUserId ??
        null;
    if (mdlUid) {
        const [[uByMdl]] = await db.query(
            `SELECT id FROM users WHERE mydigilearn_user_id = ? LIMIT 1`,
            [String(mdlUid)]
        );
        if (uByMdl) return Number(uByMdl.id);
    }

    // 3) email (dinormalisasi)
    if (claims.email) {
        const [[uByEmail]] = await db.query(
            `SELECT id FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1`,
            [norm(claims.email)]
        );
        if (uByEmail) return Number(uByEmail.id);
    }

    // 4) nik (dinormalisasi)
    if (claims.nik) {
        const [[uByNik]] = await db.query(
            `SELECT id FROM users WHERE LOWER(TRIM(nik)) = ? LIMIT 1`,
            [norm(claims.nik)]
        );
        if (uByNik) return Number(uByNik.id);
    }

    return null;
}

/** (Opsional) Paksa sinkronisasi user dari token MDL via /api/auth/sso-login */
async function ensureUserFromMdlToken({ slug, req }) {
    try {
        const origin = new URL(req.url).origin;
        const res = await fetch(`${origin}/api/auth/sso-login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: slug }),
            cache: "no-store",
        });
        const j = await res.json().catch(() => ({}));
        if (res.ok && j?.data?.id) return Number(j.data.id);
    } catch { /* ignore */ }
    return null;
}

/** Terjemahkan slug menjadi users.id */
async function resolveUserId({ slug, req, ensure }) {
    const jwtSecret = process.env.NEXTAUTH_SECRET || "";

    // /api/users/me/event-data  -> ambil dari Authorization
    if (slug === "me") {
        const { token } = await extractAuthToken(req).catch(() => ({ token: null }));
        return token?.id ? Number(token.id) : null;
    }

    // /api/users/123/event-data
    if (/^\d+$/.test(slug)) return Number(slug);

    // /api/users/<JWT>/event-data
    if (isJwtLike(slug)) {
        let payload = null;

        // Coba verify (token internal). Kalau gagal, decode (anggap token MDL)
        try {
            payload = jwtSecret ? jwt.verify(slug, jwtSecret) : jwt.decode(slug);
        } catch {
            try { payload = jwt.decode(slug); } catch { payload = null; }
        }

        // 1) Jika payload.id memang users.id lokal (divalidasi di DB)
        const localFromId = await findUserIdFromClaims({ id: payload?.id });
        if (localFromId) return localFromId;

        // 2) Fallback mapping via mydigilearn_user_id → email → nik
        let mapped = await findUserIdFromClaims(payload);
        if (mapped) return mapped;

        // 3) Jika ?ensure=1, sinkronkan dulu user lewat /api/auth/sso-login lalu coba lagi
        if (ensure) {
            const ensuredId = await ensureUserFromMdlToken({ slug, req });
            if (ensuredId) return ensuredId;
            mapped = await findUserIdFromClaims(payload);
            if (mapped) return mapped;
        }
    }

    return null;
}

export async function GET(req, { params }) {
    try {
        // Next.js 13.5+/15: params harus di-await
        const { slug } = await params;

        const url = new URL(req.url);
        const ensure = getLast(url.searchParams, "ensure") === "1";

        const userId = await resolveUserId({ slug, req, ensure });
        if (!userId) {
            return NextResponse.json({ error: "Invalid or missing user identifier" }, { status: 400 });
        }

        // Guard opsional: jika ada Authorization dan bukan admin, hanya boleh akses dirinya sendiri
        try {
            const { token } = await extractAuthToken(req);
            if (token?.id && Number(token.id) !== Number(userId) && token?.role !== "admin") {
                return NextResponse.json({ error: "Forbidden" }, { status: 403 });
            }
        } catch { /* best-effort */ }

        const event_tag = getLast(url.searchParams, "event-tag");
        const elearning_id = getLast(url.searchParams, "elearning-id");
        const elearning_type = getLast(url.searchParams, "elearning-type");

        // --- user
        const [[user]] = await db.query(`SELECT * FROM users WHERE id = ? LIMIT 1`, [userId]);
        if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

        // --- players (bisa difilter)
        let pSql = `SELECT p.* FROM players p WHERE p.user_id = ?`;
        const pParams = [userId];
        if (event_tag) { pSql += ` AND p.event_tag = ?`; pParams.push(event_tag); }
        if (elearning_id) { pSql += ` AND p.elearning_id = ?`; pParams.push(String(elearning_id)); }
        if (elearning_type != null) { pSql += ` AND COALESCE(p.elearning_type,'') = ?`; pParams.push(String(elearning_type || "")); }
        pSql += ` ORDER BY p.created_at DESC, p.id DESC`;
        const [players] = await db.query(pSql, pParams);

        // --- user_scores (ringkasan skor terbaik)
        let sSql = `SELECT us.* FROM user_scores us WHERE us.user_id = ?`;
        const sParams = [userId];
        if (event_tag) { sSql += ` AND us.event_tag = ?`; sParams.push(event_tag); }
        if (elearning_id) { sSql += ` AND us.elearning_id = ?`; sParams.push(String(elearning_id)); }
        if (elearning_type != null) { sSql += ` AND COALESCE(us.elearning_type,'') = ?`; sParams.push(String(elearning_type || "")); }
        sSql += ` ORDER BY us.timestamp DESC, us.id DESC`;
        const [scores] = await db.query(sSql, sParams);

        return NextResponse.json({
            ok: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                nik: user.nik,
                gender: user.gender,
                mydigilearn_user_id: user.mydigilearn_user_id,
                division_id: user.division_id,
                witel_id: user.witel_id,
                created_at: user.created_at,
            },
            players,
            scores,
            filters: { event_tag, elearning_id, elearning_type },
        });
    } catch (e) {
        console.error("GET /api/users/[slug]/event-data error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
