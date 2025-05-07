import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";

export async function middleware(req) {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    const { pathname } = req.nextUrl;

    if (!token) {
        const loginUrl = new URL("/pages/login", req.url);
        return NextResponse.redirect(loginUrl);
    }

    // Admin bebas akses
    if (token.role === "admin") {
        return NextResponse.next();
    }

    // User biasa tidak boleh ke /dashboard
    if (pathname.startsWith("/dashboard") && token.role !== "admin") {
        const redirectUrl = req.nextUrl.clone();
        redirectUrl.pathname = "/simulation";
        return NextResponse.redirect(redirectUrl);
    }

    // User boleh ke /simulation
    return NextResponse.next();
}

export const config = {
    matcher: ["/dashboard/:path*", "/simulation/:path*"],
};
