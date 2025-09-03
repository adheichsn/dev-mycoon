import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET;

async function verifyJwt(token) {
    if (!token || !NEXTAUTH_SECRET) return null;
    try {
        const { payload } = await jwtVerify(
            token,
            new TextEncoder().encode(NEXTAUTH_SECRET)
        );
        return payload;
    } catch {
        return null;
    }
}

export async function middleware(req) {
    const { pathname } = req.nextUrl;

    // 1) Ambil token NextAuth (cookie) – ini cara utama
    let token = await getToken({ req, secret: NEXTAUTH_SECRET });

    // 2) Fallback: Authorization: Bearer <jwt> (mis. dari fetch client)
    if (!token) {
        const authHeader = req.headers.get("authorization") || "";
        if (authHeader.startsWith("Bearer ")) {
            const raw = authHeader.slice(7).trim();
            token = await verifyJwt(raw);
        }
    }

    // 3) Fallback: cookie "app-token" (kalau kamu set manual)
    if (!token) {
        const cookieToken = req.cookies.get("app-token")?.value;
        if (cookieToken) token = await verifyJwt(cookieToken);
    }

    // === Proteksi route ===
    const isProtected = pathname.startsWith("/dashboard") || pathname.startsWith("/simulation");

    if (!token && isProtected) {
        // belum login → ke halaman login
        return NextResponse.redirect(new URL("/pages/login", req.url));
    }

    // butuh admin untuk /dashboard
    if (pathname.startsWith("/dashboard") && token?.role !== "admin") {
        return NextResponse.redirect(new URL("/simulation", req.url));
    }

    if (pathname.startsWith("/pages/login") && token) {
        return NextResponse.redirect(new URL("/simulation", req.url));
    }

    return NextResponse.next();
}

// Atur hanya path yang perlu aja, supaya /api, /webhooks, /gbl, assets, dll nggak kena
export const config = {
    matcher: [
        "/dashboard",
        "/dashboard/:path*",
        "/simulation",
        "/simulation/:path*",
        "/pages/login",
    ],
};
