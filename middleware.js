import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;

export async function middleware(req) {
    const url = new URL(req.url);
    const { pathname, searchParams } = url;

    // Mirror param SSO -> cookies
    if (pathname === "/sso") {
        const res = NextResponse.next();

        const set = (name, ...keys) => {
            for (const q of keys) {
                const v = searchParams.get(q);
                if (v) {
                    res.cookies.set(name, v, {
                        path: "/",
                        sameSite: "lax",
                        maxAge: 60 * 60 * 24, // 1 hari
                        secure: process.env.NODE_ENV === "production",
                    });
                    break;
                }
            }
        };

        // Support kebab-case dan snake_case
        set("event-tag", "event-tag", "event_tag");
        set("elearning-id", "elearning-id", "elearning_id");
        set("elearning-type", "elearning-type", "elearning_type");
        set("callbackUrl", "callbackUrl", "callback_url");

        // Jangan redirect langsung, biarkan SSOPage yang handle
        return res;
    }

    // --- Proteksi route ---
    let token = await getToken({ req, secret });

    if (!token) {
        const authHeader = req.headers.get("authorization");
        if (authHeader?.startsWith("Bearer ")) {
            const jwtToken = authHeader.split(" ")[1];
            try {
                token = jwt.verify(jwtToken, secret);
            } catch {
                // ignore
            }
        }
    }

    // Kalau user belum login dan akses protected routes
    if (!token && (pathname.startsWith("/dashboard") || pathname.startsWith("/simulation"))) {
        return NextResponse.redirect(new URL("/pages/login", req.url));
    }

    // Role check
    if (pathname.startsWith("/dashboard") && token?.role !== "admin") {
        return NextResponse.redirect(new URL("/simulation", req.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: ["/sso", "/dashboard/:path*", "/simulation/:path*"],
};
