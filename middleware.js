import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;

export async function middleware(req) {
    const url = new URL(req.url);
    const { pathname, searchParams, origin } = url;

    // 1) Mirror param SSO -> cookies (overwrite setiap hit)
    if (pathname === "/sso") {
        const res = NextResponse.next();

        const set = (name, q) => {
            const v = searchParams.get(q);
            if (v) {
                res.cookies.set(name, v, {
                    path: "/",
                    sameSite: "lax",
                    maxAge: 60 * 60 * 24, // 1 hari; sesuaikan
                    secure: process.env.NODE_ENV === "production",
                });
            }
        };

        set("event-tag", "event-tag");
        set("elearning-id", "elearning-id");
        set("elearning-type", "elearning-type");
        set("callbackUrl", "callbackUrl");

        const cb = searchParams.get("callbackUrl");
        if (cb && cb.startsWith("/")) {
            return NextResponse.redirect(new URL(cb, origin), { headers: res.headers });
        }
        return res;
    }

    let token = await getToken({ req, secret });

    if (!token) {
        const authHeader = req.headers.get("authorization");
        if (authHeader?.startsWith("Bearer ")) {
            const jwtToken = authHeader.split(" ")[1];
            try {
                token = jwt.verify(jwtToken, secret);
            } catch { /* ignore */ }
        }
    }

    if (!token && (pathname.startsWith("/dashboard") || pathname.startsWith("/simulation"))) {
        return NextResponse.redirect(new URL("/pages/login", req.url));
    }

    if (pathname.startsWith("/dashboard") && token?.role !== "admin") {
        return NextResponse.redirect(new URL("/simulation", req.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: ["/sso", "/dashboard/:path*", "/simulation/:path*"],
};
