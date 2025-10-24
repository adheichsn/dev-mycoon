import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { normalizeGender } from "@/lib/gender";

/* helpers */
const isJwtLike = (s) => typeof s === "string" && s.split(".").length >= 3 && s.length > 20;
const norm = (s) => String(s ?? "").trim().toLowerCase();
const getLast = (sp, k) => { const a = sp.getAll(k); return a.length ? a[a.length - 1] : null; };
const toPlain = (o) =>
    JSON.parse(JSON.stringify(o, (_, v) =>
        typeof v === "bigint" ? v.toString() :
            v instanceof Date ? v.toISOString() : v
    ));

/* Helper function to get query params */
const getQueryParam = (url, param, defaultValue = null) => {
  const paramValue = url.searchParams.get(param);
  return paramValue ? paramValue : defaultValue;
};

async function findUserIdFromClaims(claims) {
    if (!claims || typeof claims !== "object") return null;

    const rawId = claims.id;
    if (rawId && /^\d+$/.test(String(rawId))) {
        const [[x]] = await db.query(`SELECT id FROM users WHERE id=? LIMIT 1`, [Number(rawId)]);
        if (x) return Number(x.id);
    }

    const mdlUid = claims.mydigilearn_user_id ?? claims["mydigilearn-user-id"] ?? claims.mydigilearnUserId ?? null;
    if (mdlUid) {
        const [[u]] = await db.query(`SELECT id FROM users WHERE mydigilearn_user_id=? LIMIT 1`, [String(mdlUid)]);
        if (u) return Number(u.id);
    }

    if (claims.email) {
        const [[u]] = await db.query(`SELECT id FROM users WHERE LOWER(TRIM(email))=? LIMIT 1`, [norm(claims.email)]);
        if (u) return Number(u.id);
    }

    if (claims.nik) {
        const [[u]] = await db.query(`SELECT id FROM users WHERE LOWER(TRIM(nik))=? LIMIT 1`, [norm(claims.nik)]);
        if (u) return Number(u.id);
    }

    return null;
}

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
    } catch { }
    return null;
}

async function resolveUserId({ slug, req, ensure }) {
    const jwtSecret = process.env.NEXTAUTH_SECRET || "";
    if (!jwtSecret) {
        throw new Error("JWT secret is missing");
    }

    if (slug === "me") {
        const { token } = await extractAuthToken(req).catch(() => ({ token: null }));
        return token?.id ? Number(token.id) : null;
    }
    if (/^\d+$/.test(slug)) return Number(slug);

    if (isJwtLike(slug)) {
        let payload = null;
        try { payload = jwt.verify(slug, jwtSecret); }
        catch { try { payload = jwt.decode(slug); } catch { payload = null; } }

        const fromId = await findUserIdFromClaims({ id: payload?.id });
        if (fromId) return fromId;

        let mapped = await findUserIdFromClaims(payload);
        if (mapped) return mapped;

        if (ensure) {
            const ensuredId = await ensureUserFromMdlToken({ slug, req });
            if (ensuredId) return ensuredId;
            mapped = await findUserIdFromClaims(payload);
            if (mapped) return mapped;
        }
    }
    return null;
}

export async function GET(req, ctx) {
    const url = new URL(req.url);
    const DEBUG = url.searchParams.get("debug") === "1";

    try {
        const { slug } = await ctx.params;
        const ensure = getLast(url.searchParams, "ensure") === "1";
        const userId = await resolveUserId({ slug, req, ensure });
        if (!userId) return NextResponse.json({ error: "Invalid or missing user identifier" }, { status: 400 });

        // pagination untuk meredam result besar
        const limitRaw = Number(getLast(url.searchParams, "limit") || 200);
        const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, limitRaw), 1000) : 200;

        const event_tag = getQueryParam(url, "event-tag");
        const elearning_id = getQueryParam(url, "elearning-id");
        const elearning_type = getQueryParam(url, "elearning-type");

        // --- user
        const [[user]] = await db.query(`SELECT * FROM users WHERE id=? LIMIT 1`, [userId]);
        if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

        // --- players (select kolom yang dibutuhkan saja)
        let pSql = `
            SELECT
                p.id,
                p.user_id,
                p.mdl_user_id,
                p.event_tag,
                p.elearning_id,
                p.elearning_type,
                p.status,
                p.game_stage_progress,
                p.prospecting_and_profiling_score,
                p.rapport_score,
                p.probing_score,
                p.solution_score,
                p.objection_and_closing_score,
                p.last_stage,
                p.last_score
            FROM players p
            WHERE p.user_id=?
        `;
        const pParams = [userId];
        if (event_tag) { pSql += ` AND p.event_tag = ?`; pParams.push(event_tag); }
        if (elearning_id) { pSql += ` AND p.elearning_id = ?`; pParams.push(String(elearning_id)); }
        if (elearning_type != null) {
            if (String(elearning_type) === "") pSql += ` AND p.elearning_type = ''`;
            else { pSql += ` AND p.elearning_type = ?`; pParams.push(String(elearning_type)); }
        }
        pSql += ` ORDER BY p.id DESC LIMIT ?`;
        pParams.push(limit);
        const [players] = await db.query(pSql, pParams);

        // --- user_scores (tanpa COALESCE; ORDER BY id DESC; LIMIT)
        let sSql = `SELECT us.* FROM user_scores us WHERE us.user_id=?`;
        const sParams = [userId];
        if (event_tag) { sSql += ` AND us.event_tag = ?`; sParams.push(event_tag); }
        if (elearning_id) { sSql += ` AND us.elearning_id = ?`; sParams.push(String(elearning_id)); }
        if (elearning_type != null) {
            if (String(elearning_type) === "") sSql += ` AND us.elearning_type = ''`;
            else { sSql += ` AND us.elearning_type = ?`; sParams.push(String(elearning_type)); }
        }
        sSql += ` ORDER BY us.id DESC LIMIT ?`;
        sParams.push(limit);
        const [scores] = await db.query(sSql, sParams);

        const body = toPlain({
            ok: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                nik: user.nik,
                gender: normalizeGender(user.gender),
            },
            players, // Hanya kolom yang dibutuhkan
            scores,
            filters: { event_tag, elearning_id, elearning_type, limit },
            ...(DEBUG && { debug: { node: process.version, runtime: "nodejs" } })
        });

        return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
        console.error("GET /api/users/[slug]/event-data error:", e?.stack || e);
        if (url.searchParams.get("debug") === "1") {
            return NextResponse.json({ error: e?.message || String(e), stack: e?.stack }, { status: 500 });
        }
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
