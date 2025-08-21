import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;

export async function middleware(req) {
    const { pathname } = req.nextUrl;

    // 1) Cek token dari NextAuth session (cookies)
    let token = await getToken({ req, secret });

    // 2) Kalau belum ada, cek dari Authorization header (Bearer)
    if (!token) {
        const authHeader = req.headers.get("authorization");
        if (authHeader && authHeader.startsWith("Bearer ")) {
            const jwtToken = authHeader.split(" ")[1];
            try {
                token = jwt.verify(jwtToken, secret);
            } catch (err) {
                // ignore
            }
        }
    }

    // 3) Tambahan: coba cookie "app-token" (diset oleh /api/auth/login)
    if (!token) {
        const cookieToken = req.cookies.get("app-token")?.value;
        if (cookieToken) {
            try {
                token = jwt.verify(cookieToken, process.env.JWT_SECRET);
            } catch (err) {
                // ignore
            }
        }
    }

    // --- Proteksi route
    if (!token && (pathname.startsWith("/dashboard") || pathname.startsWith("/simulation"))) {
        return NextResponse.redirect(new URL("/pages/login", req.url));
    }

    if (pathname.startsWith("/dashboard") && token?.role !== "admin") {
        return NextResponse.redirect(new URL("/simulation", req.url));
    }

    // Lolos
    return NextResponse.next();
}

export const config = {
    // cover exact path & subpath
    matcher: ["/dashboard", "/dashboard/:path*", "/simulation", "/simulation/:path*"],
};
