import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";

export async function middleware(req) {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    const { pathname } = req.nextUrl;

    if (!token) {
        return NextResponse.redirect(new URL("/pages/login", req.url));
    }

    // Admin boleh ke mana saja
    if (token.role === "admin") {
        return NextResponse.next();
    }

    // User biasa tidak boleh ke /dashboard
    if (pathname.startsWith("/dashboard")) {
        return NextResponse.redirect(new URL("/simulation", req.url));
    }

    // User biasa hanya boleh ke /simulation
    if (pathname.startsWith("/simulation") && token.role === "user") {
        return NextResponse.next();
    }

    // Jika role tidak dikenali atau akses tidak diizinkan
    return NextResponse.redirect(new URL("/", req.url));
}

export const config = {
    matcher: ["/dashboard/:path*", "/simulation/:path*"],
};
