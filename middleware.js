import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;

export async function middleware(req) {
    const { pathname } = req.nextUrl;

    // 1. Cek token dari NextAuth session (cookies)
    let token = await getToken({ req, secret });

    // 2. Kalau belum ada, cek dari Authorization header (Bearer)
    if (!token) {
        const authHeader = req.headers.get("authorization");
        if (authHeader && authHeader.startsWith("Bearer ")) {
            const jwtToken = authHeader.split(" ")[1];
            try {
                token = jwt.verify(jwtToken, secret);
            } catch (err) {
                // Token invalid, do nothing (biar jatuh ke redirect)
            }
        }
    }

    // --- Cek authentication dan role
    if (!token && (pathname.startsWith("/dashboard") || pathname.startsWith("/simulation"))) {
        return NextResponse.redirect(new URL("/pages/login", req.url));
    }

    if (pathname.startsWith("/dashboard") && token?.role !== "admin") {
        return NextResponse.redirect(new URL("/simulation", req.url));
    }

    // Kalau lolos, lanjut
    return NextResponse.next();
}

export const config = {
    matcher: ["/dashboard/:path*", "/simulation/:path*"],
};
