import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

export default withAuth({
    pages: {
        signIn: "/pages/login",
    },
    callbacks: {
        authorized: ({ token, req }) => {
            const { pathname } = req.nextUrl;

            if (!token) return false;

            // ❌ User biasa tidak boleh ke dashboard
            if (pathname.startsWith("/dashboard") && token.role !== "admin") {
                const url = req.nextUrl.clone();
                url.pathname = "/";
                return NextResponse.redirect(url);
            }
            if (pathname.startsWith("/simulation") && token.role === "admin") {
                const url = req.nextUrl.clone();
                url.pathname = "/dashboard";
                return NextResponse.redirect(url);
            }

            return true;
        },
    },
});

export const config = {
    matcher: ["/dashboard", "/simulation"],
};
