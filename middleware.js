import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;
const isProd = process.env.NODE_ENV === "production";

/** ====== ALLOWED PARENT ORIGINS (iframe) ====== */

// MDL utama (prod)
const MDL_CORE = [
    "https://mydigilearn.id",
    "https://www.mydigilearn.id",
    "https://*.mydigilearn.id",
];

// MDL dev/staging/preprod (aktif hanya saat non-prod)
const MDL_DEV = [
    "http://mydigilearn.io:8080",
    "https://mydigilearn.web.id",
    "https://preprod.mydigilearn.web.id",
];

// (opsional) extra tester via ENV, comma separated
const EXTRA = (process.env.EXTRA_IFRAME_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

// gabungan final
const ALLOWED_PARENTS = isProd
    ? [...MDL_CORE, ...EXTRA]
    : [...MDL_CORE, ...MDL_DEV, ...EXTRA];

/** match helper utk referer/origin, support wildcard *.domain  */
function parentAllowed(pattern, value) {
    if (!value) return false;
    try {
        const u = new URL(value);

        // protokol di pattern
        const proto = pattern.startsWith("https://") ? "https:" : "http:";
        if (u.protocol !== proto) return false;

        // hapus scheme
        const pat = pattern.replace(/^https?:\/\//, "");

        // wildcard *.domain.tld
        if (pat.startsWith("*.")) {
            const base = pat.slice(2); // "mydigilearn.id"
            // allow host yg sama persis atau subdomain-nya
            return u.hostname === base || u.hostname.endsWith("." + base);
        }

        // non-wildcard: cocokkan prefix (termasuk port bila ada)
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
    const byFlag = url.searchParams.get("embed") === "1"; // saklar manual untuk dev

    return byRef || byOri || byFlag;
}

export async function middleware(req) {
    const url = new URL(req.url);
    const { pathname, searchParams } = url;

    const res = NextResponse.next();

    /** ---------- Security headers (pusat di middleware) ---------- */
    res.headers.delete("X-Frame-Options"); // jangan biarkan memblok iframe
    res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
    res.headers.set("Cross-Origin-Embedder-Policy", "credentialless");
    res.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
    res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.headers.set("X-Content-Type-Options", "nosniff");

    // CSP frame-ancestors: blok halaman sensitif, lainnya allow MDL + dev (non-prod)
    const allowListStr = ALLOWED_PARENTS
        .concat(!isProd ? ["http://localhost:3000"] : [])
        .join(" ");

    const isSensitive =
        pathname.startsWith("/api/auth") ||
        pathname.startsWith("/pages/login");

    const csp = isSensitive
        ? `frame-ancestors 'self'`
        : `frame-ancestors 'self' ${allowListStr}`;

    res.headers.set("Content-Security-Policy", csp);
    res.headers.set("Permissions-Policy", `fullscreen=(self ${allowListStr})`);

    /** ---------- /sso: mirror query -> cookies ---------- */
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

    /** ---------- Proteksi route + kelonggaran embed-mode ---------- */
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

// jalankan utk semua dokumen HTML (kecuali aset statis)
export const config = {
    matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
