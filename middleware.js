import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;
const isProd = process.env.NODE_ENV === "production";

const EXTRA = (process.env.EXTRA_IFRAME_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const MDL_ORIGINS = [
    "https://mydigilearn.id",
    "https://www.mydigilearn.id",
    "https://*.mydigilearn.id", // <-- ini yang bikin semua subdomain MDL boleh embed
    ...EXTRA,
];

function isFromAllowedParent(req, url) {
    const referer = req.headers.get("referer") || "";
    const origin = req.headers.get("origin") || "";
    const allow = (val) =>
        MDL_ORIGINS.some((o) => {
            if (o.includes("*.")) {
                const base = o.replace("https://*.", "");
                return val.startsWith("https://") && (new URL(val).host === base || new URL(val).host.endsWith("." + base));
            }
            return val.startsWith(o);
        });
    const byRef = referer && allow(referer);
    const byOri = origin && allow(origin);
    const byFlag = url.searchParams.get("embed") === "1"; // saklar manual
    return byRef || byOri || byFlag;
}

export async function middleware(req) {
    const url = new URL(req.url);
    const { pathname, searchParams } = url;

    const res = NextResponse.next();

    // ---- Security headers pusat di sini ----
    res.headers.delete("X-Frame-Options");
    res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
    res.headers.set("Cross-Origin-Embedder-Policy", "credentialless");
    res.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
    res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.headers.set("X-Content-Type-Options", "nosniff");

    const allowList = MDL_ORIGINS.concat(!isProd ? ["http://localhost:3000"] : []).join(" ");
    const isSensitive =
        pathname.startsWith("/api/auth") ||
        pathname.startsWith("/pages/login");

    // Non-sensitif → boleh di-iframe oleh MDL (dan EXTRA origins kalau ada)
    const csp = isSensitive
        ? `frame-ancestors 'self'`
        : `frame-ancestors 'self' ${allowList}`;

    res.headers.set("Content-Security-Policy", csp);
    res.headers.set("Permissions-Policy", `fullscreen=(self ${allowList})`);

    // ---- /sso: mirror query -> cookies; kalau dari parent allowed, pakai SameSite=None ----
    if (pathname === "/sso") {
        const sameSite = isFromAllowedParent(req, url) ? "none" : "lax";
        const secure = isProd;

        const set = (name, ...keys) => {
            for (const q of keys) {
                const v = searchParams.get(q);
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
        return res;
    }

    // ---- Proteksi route dgn kelonggaran saat embed mode ----
    let token = await getToken({ req, secret });
    if (!token) {
        const authHeader = req.headers.get("authorization");
        if (authHeader?.startsWith("Bearer ")) {
            const jwtToken = authHeader.split(" ")[1];
            try { token = jwt.verify(jwtToken, secret); } catch { }
        }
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

    return res;
}

export const config = {
    matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
