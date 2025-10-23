import { NextResponse } from "next/server";
import { extractAuthToken } from "@/lib/auth/extractToken";

const isProd = process.env.NODE_ENV === "production";

/** ====== ALLOWED PARENT ORIGINS (iframe) ====== */
const MDL_CORE = [
    "https://mydigilearn.id",
    "https://www.mydigilearn.id",
    "https://*.mydigilearn.id",
    "https://api.staging.mydigilearn.web.id",
];
const MDL_DEV = [
    "http://mydigilearn.io:8080",
    "https://mydigilearn.web.id",
    "https://preprod.mydigilearn.web.id",
];
const EXTRA = (process.env.EXTRA_IFRAME_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const ALLOWED_PARENTS = isProd ? [...MDL_CORE, ...EXTRA] : [...MDL_CORE, ...MDL_DEV, ...EXTRA];

function parentAllowed(pattern, value) {
    if (!value) return false;
    try {
        const u = new URL(value);
        const proto = pattern.startsWith("https://") ? "https:" : "http:";
        if (u.protocol !== proto) return false;

        const pat = pattern.replace(/^https?:\/\//, "");
        if (pat.startsWith("*.")) {
            const base = pat.slice(2);
            return u.hostname === base || u.hostname.endsWith("." + base);
        }
        return value.startsWith(pattern);
    } catch {
        return false;
    }
}

function isFromAllowedParent(req, url) {
    const referer = req.headers.get("referer") || "";
    const origin = req.headers.get("origin") || "";
    const byRef = ALLOWED_PARENTS.some((p) => parentAllowed(p, referer));
    const byOri = ALLOWED_PARENTS.some((p) => parentAllowed(p, origin));
    const byFlag = url.searchParams.get("embed") === "1";
    return byRef || byOri || byFlag;
}

export async function middleware(req) {
    const url = new URL(req.url);
    const { pathname } = url;

    // ====== LEWATKAN SEMUA /api/* SUPAYA TIDAK MENGGANGGU ENDPOINT API ======
    if (pathname.startsWith("/api/")) {
        return NextResponse.next();
    }

    const res = NextResponse.next();

    /** ---------- Security headers (hanya untuk non-API) ---------- */
    res.headers.delete("X-Frame-Options");
    res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
    // res.headers.set("Cross-Origin-Embedder-Policy", "credentialless");
    res.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
    res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.headers.set("X-Content-Type-Options", "nosniff");

    const allowListStr = ALLOWED_PARENTS.concat(!isProd ? ["http://localhost:3000"] : []).join(" ");
    const isSensitive = pathname.startsWith("/api/auth") || pathname.startsWith("/pages/login");
    const csp = isSensitive ? `frame-ancestors 'self'` : `frame-ancestors 'self' ${allowListStr}`;
    res.headers.set("Content-Security-Policy", csp);
    res.headers.set("Permissions-Policy", `fullscreen=(self ${allowListStr})`);

    /** ---------- /sso: mirror query -> cookies + token ---------- */
    if (pathname === "/sso") {
        const sameSite = isFromAllowedParent(req, url) ? "none" : "lax";
        const secure = isProd;

        const set = (name, ...keys) => {
            for (const q of keys) {
                const v = url.searchParams.get(q);
                if (v) {
                    res.cookies.set(name, v, { path: "/", sameSite, secure, maxAge: 60 * 60 * 24 });
                    break;
                }
            }
        };
        set("event-tag", "event-tag", "event_tag");
        set("elearning-id", "elearning-id", "elearning_id");
        set("elearning-type", "elearning-type", "elearning_type");
        set("callbackUrl", "callbackUrl", "callback_url");
        set("mydigilearn-user-id", "mydigilearn-user-id", "mydigilearn_user_id");

        const incomingToken = url.searchParams.get("token");
        if (incomingToken) {
            res.cookies.set("access-token", incomingToken, {
                path: "/",
                sameSite,
                secure,
                maxAge: 60 * 60,
            });
        }

        const cb = url.searchParams.get("callbackUrl") || url.searchParams.get("callback_url");
        if (cb) {
            try {
                const dest = new URL(cb, url.origin);
                for (const key of [
                    "token",
                    "event-tag", "event_tag",
                    "elearning-id", "elearning_id",
                    "elearning-type", "elearning_type",
                    "mydigilearn-user-id", "mydigilearn_user_id",
                ]) {
                    const v = url.searchParams.get(key);
                    if (v) dest.searchParams.set(key, v);
                }
                return NextResponse.redirect(dest);
            } catch { }
        }

        return res;
    }

    /** ---------- Proteksi route + kelonggaran embed-mode ---------- */
    if (pathname.startsWith("/simulation") || pathname.startsWith("/dashboard")) {
        let token = null;
        try {
            ({ token } = await extractAuthToken(req));
        } catch {
            token = null;
        }

        if (pathname.startsWith("/simulation")) {
            if (!token && !isFromAllowedParent(req, url)) {
                return NextResponse.redirect(new URL("/pages/login", req.url));
            }
            return res;
        }

        if (pathname.startsWith("/dashboard")) {
            if (!token) return NextResponse.redirect(new URL("/pages/login", req.url));
            if (token?.role !== "admin") return NextResponse.redirect(new URL("/simulation", req.url));
            return res;
        }
    }

    return res;
}

// KECUALIKAN /api/* dari middleware
export const config = {
    matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"],
};
