import { getToken } from "next-auth/jwt";
import jwt from "jsonwebtoken";

const DEBUG = (process.env.SSO_DEBUG || "").toString() === "1";

function hget(req, key) {
    // aman untuk NextRequest (Web API) dan Node IncomingMessage
    if (typeof req?.headers?.get === "function") return req.headers.get(key);
    if (req?.headers) return req.headers[key] || req.headers[key.toLowerCase()];
    return null;
}

async function exchangeToInternal(req, rawToken) {
    try {
        const proto = hget(req, "x-forwarded-proto") || "http";
        const host = hget(req, "x-forwarded-host") || hget(req, "host");
        const base =
            host ? `${proto}://${host}` : (process.env.NEXT_PUBLIC_BASE_URL);

        const res = await fetch(`${base}/api/auth/sso-login`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "cache-control": "no-store" },
            body: JSON.stringify({ token: rawToken }),
            cache: "no-store",
        });

        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.data?.token) return json.data.token;
    } catch (e) {
        if (DEBUG) console.warn("[extractAuthToken] exchange error:", e?.message);
    }
    return null;
}

export async function extractAuthToken(req) {
    const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;

    // 1) Coba cookie NextAuth (session)
    try {
        const t = await getToken({ req, secret });
        if (t?.id) return { token: t, source: "cookie" };
    } catch (e) {
        if (DEBUG) console.warn("[extractAuthToken] getToken error:", e?.message);
    }

    // helper verify
    const tryVerify = (raw, source) => {
        try {
            const decoded = jwt.verify(raw, secret);
            if (decoded?.id) return { token: decoded, source };
        } catch { }
        return null;
    };

    // 2) Authorization: Bearer ...
    const authHeader = hget(req, "authorization") || hget(req, "Authorization");
    if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
        const raw = authHeader.slice(7).trim();

        // 2a) kalau sudah internal JWT
        const verified = tryVerify(raw, "bearer-internal");
        if (verified) return verified;

        // 2b) kemungkinan token MDL → tukar ke internal
        const exchanged = await exchangeToInternal(req, raw);
        if (exchanged) {
            const verifiedEx = tryVerify(exchanged, "bearer-mdl-exchanged");
            if (verifiedEx) return verifiedEx;
        }
    }

    // 3) Cookie "access-token" (embed)
    const cookieHeader = hget(req, "cookie") || "";
    const m = cookieHeader.match(/(?:^|;\s*)access-token=([^;]+)/);
    if (m) {
        const raw = decodeURIComponent(m[1]);

        // 3a) coba sebagai internal
        const verified = tryVerify(raw, "cookie-access-internal");
        if (verified) return verified;

        // 3b) kalau itu token MDL → tukar
        const exchanged = await exchangeToInternal(req, raw);
        if (exchanged) {
            const verifiedEx = tryVerify(exchanged, "cookie-access-mdl-exchanged");
            if (verifiedEx) return verifiedEx;
        }
    }

    return { token: null, source: "none" };
}
