import { getToken } from "next-auth/jwt";

const DEBUG = (process.env.SSO_DEBUG || "").toString() === "1";

function hget(req, key) {
    if (typeof req?.headers?.get === "function") return req.headers.get(key);
    if (req?.headers) return req.headers[key] || req.headers[key.toLowerCase()];
    return null;
}

function getSecretValue() {
    return process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET || null;
}

function base64UrlToUint8Array(input) {
    const base64 = String(input || "")
        .replace(/-/g, "+")
        .replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);

    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return bytes;
}

function base64UrlToString(input) {
    const bytes = base64UrlToUint8Array(input);
    return new TextDecoder().decode(bytes);
}

async function verifyHS256JWT(raw) {
    try {
        const secret = getSecretValue();
        if (!secret) return null;

        const parts = String(raw || "").split(".");
        if (parts.length !== 3) return null;

        const [encodedHeader, encodedPayload, encodedSignature] = parts;

        const header = JSON.parse(base64UrlToString(encodedHeader));
        const payload = JSON.parse(base64UrlToString(encodedPayload));

        if (header?.alg !== "HS256") return null;

        const key = await crypto.subtle.importKey(
            "raw",
            new TextEncoder().encode(secret),
            { name: "HMAC", hash: "SHA-256" },
            false,
            ["verify"]
        );

        const data = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
        const signature = base64UrlToUint8Array(encodedSignature);

        const ok = await crypto.subtle.verify("HMAC", key, signature, data);
        if (!ok) return null;

        const now = Math.floor(Date.now() / 1000);

        if (payload?.exp && now >= payload.exp) return null;
        if (payload?.nbf && now < payload.nbf) return null;

        if (payload?.id) return payload;
    } catch (e) {
        if (DEBUG) console.warn("[extractAuthToken] verifyHS256JWT error:", e?.message);
    }

    return null;
}

async function exchangeToInternal(req, rawToken) {
    try {
        const proto = hget(req, "x-forwarded-proto") || "http";
        const host = hget(req, "x-forwarded-host") || hget(req, "host");
        const base = host ? `${proto}://${host}` : process.env.NEXT_PUBLIC_BASE_URL;

        if (!base) return null;

        const cookieHeader = hget(req, "cookie") || "";

        const res = await fetch(`${base}/api/auth/sso-login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "cache-control": "no-store",
                ...(cookieHeader ? { cookie: cookieHeader } : {}),
            },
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
    const secret = getSecretValue();

    // 1) Session NextAuth
    try {
        const t = await getToken({ req, secret });
        if (t?.id) return { token: t, source: "cookie" };
    } catch (e) {
        if (DEBUG) console.warn("[extractAuthToken] getToken error:", e?.message);
    }

    // 2) Authorization: Bearer
    const authHeader = hget(req, "authorization") || hget(req, "Authorization");
    if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
        const raw = authHeader.slice(7).trim();

        // 2a) internal token langsung
        const verified = await verifyHS256JWT(raw);
        if (verified) return { token: verified, source: "bearer-internal" };

        // 2b) kemungkinan token MDL → tukar ke internal
        const exchanged = await exchangeToInternal(req, raw);
        if (exchanged) {
            const verifiedEx = await verifyHS256JWT(exchanged);
            if (verifiedEx) return { token: verifiedEx, source: "bearer-mdl-exchanged" };
        }
    }

    // 3) Cookie access-token
    const cookieHeader = hget(req, "cookie") || "";
    const m = cookieHeader.match(/(?:^|;\s*)access-token=([^;]+)/);

    if (m) {
        const raw = decodeURIComponent(m[1]);

        // 3a) internal token langsung
        const verified = await verifyHS256JWT(raw);
        if (verified) return { token: verified, source: "cookie-access-internal" };

        // 3b) token MDL → tukar ke internal
        const exchanged = await exchangeToInternal(req, raw);
        if (exchanged) {
            const verifiedEx = await verifyHS256JWT(exchanged);
            if (verifiedEx) return { token: verifiedEx, source: "cookie-access-mdl-exchanged" };
        }
    }

    return { token: null, source: "none" };
}