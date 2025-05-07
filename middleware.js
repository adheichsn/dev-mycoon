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

            // Admin boleh akses /dashboard dan /simulation
            if (pathname.startsWith("/simulation") && token.role === "admin") {
                return true; // Admin boleh ke /simulation
            }

            if (pathname.startsWith("/dashboard") && token.role === "admin") {
                return true; // Admin boleh ke /dashboard
            }

            // User biasa tidak boleh akses /dashboard, harus ke /simulation
            if (pathname.startsWith("/dashboard") && token.role === "user") {
                const url = req.nextUrl.clone();
                url.pathname = "/simulation";
                return NextResponse.redirect(url); // Redirect ke /simulation
            }

            // User biasa hanya boleh akses /simulation
            if (pathname.startsWith("/simulation") && token.role === "user") {
                return true; // User biasa bisa akses /simulation
            }

            return false; // Jika tidak memenuhi kondisi di atas, redirect atau akses diblokir
        },
    },
});

export const config = {
    matcher: ["/dashboard", "/simulation"],
};
