export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";
import { normalizeGender } from "@/lib/gender";

/* ------------ helpers ------------ */
const isJwtLike = (s) => typeof s === "string" && s.split(".").length >= 3 && s.length > 20;
const norm = (s) => String(s ?? "").trim().toLowerCase();
const getLast = (sp, k) => {
    const all = sp.getAll(k);
    return all.length ? all[all.length - 1] : null;
};

// Pastikan semua value aman untuk JSON (bigint -> string, Date -> ISO)
const toPlain = (obj) =>
    JSON.parse(
        JSON.stringify(obj, (_, v) =>
            typeof v === "bigint" ? v.toString() :
                v instanceof Date ? v.toISOString() : v
        )
    );

async function findUserIdFromClaims(claims) {
    if (!claims || typeof claims !== "object") return null;

    const rawId = claims.id;
    if (rawId && /^\d+$/.test(String(rawId))) {
        const [[exists]] = await db.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [Number(rawId)]);
        if (exists) return Number(exists.id);
    }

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

    if (claims.email) {
        const [[uByEmail]] = await db.query(
            `SELECT id FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1`,
            [norm(claims.email)]
        );
        if (uByEmail) return Number(uByEmail.id);
    }

    if (claims.nik) {
        const [[uByNik]] = await db.query(
            `SELECT id FROM users WHERE LOWER(TRIM(nik)) = ? LIMIT 1`,
            [norm(claims.nik)]
        );
        if (uByNik) return Number(uByNik.id);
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

    if (slug === "me") {
        const { token } = await extractAuthToken(req).catch(() => ({ token: null }));
        return token?.id ? Number(token.id) : null;
    }
    if (/^\d+$/.test(slug)) return Number(slug);

    if (isJwtLike(slug)) {
        let payload = null;
        try { payload = jwtSecret ? jwt.verify(slug, jwtSecret) : jwt.decode(slug); }
        catch { try { payload = jwt.decode(slug); } catch { payload = null; } }

        const localFromId = await findUserIdFromClaims({ id: payload?.id });
        if (localFromId) return localFromId;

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
        if (!userId) {
            return NextResponse.json({ error: "Invalid or missing user identifier" }, { status: 400 });
        }

        const event_tag = getLast(url.searchParams, "event-tag");
        const elearning_id = getLast(url.searchParams, "elearning-id");
        const elearning_type = getLast(url.searchParams, "elearning-type");

        // --- user
        const [[user]] = await db.query(`SELECT * FROM users WHERE id = ? LIMIT 1`, [userId]);
        if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

        // --- players
        let pSql = `SELECT p.* FROM players p WHERE p.user_id = ?`;
        const pParams = [userId];
        if (event_tag) { pSql += ` AND p.event_tag = ?`; pParams.push(event_tag); }
        if (elearning_id) { pSql += ` AND p.elearning_id = ?`; pParams.push(String(elearning_id)); }
        if (elearning_type != null) { pSql += ` AND COALESCE(p.elearning_type,'') = ?`; pParams.push(String(elearning_type || "")); }
        pSql += ` ORDER BY p.created_at DESC, p.id DESC`;
        const [players] = await db.query(pSql, pParams);

        // --- scores
        let sSql = `SELECT us.* FROM user_scores us WHERE us.user_id = ?`;
        const sParams = [userId];
        if (event_tag) { sSql += ` AND us.event_tag = ?`; sParams.push(event_tag); }
        if (elearning_id) { sSql += ` AND us.elearning_id = ?`; sParams.push(String(elearning_id)); }
        if (elearning_type != null) { sSql += ` AND COALESCE(us.elearning_type,'') = ?`; sParams.push(String(elearning_type || "")); }
        sSql += ` ORDER BY us.timestamp DESC, us.id DESC`;
        const [scores] = await db.query(sSql, sParams);

        const body = toPlain({
            ok: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                nik: user.nik,
                gender: normalizeGender(user.gender),
                mydigilearn_user_id: user.mydigilearn_user_id,
                division_id: user.division_id,
                witel_id: user.witel_id,
                created_at: user.created_at,
            },
            players,
            scores,
            filters: { event_tag, elearning_id, elearning_type },
        });

        return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
        console.error("GET /api/users/[slug]/event-data error:", e?.stack || e);
        if (DEBUG) {
            return NextResponse.json(
                { error: e?.message || String(e), stack: e?.stack },
                { status: 500 }
            );
        }
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}