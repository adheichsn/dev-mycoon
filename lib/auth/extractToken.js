import { getToken } from "next-auth/jwt";
import jwt from "jsonwebtoken";

export async function extractAuthToken(req) {
    const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;

    // 1) NextAuth session via cookie
    try {
        const sessionToken = await getToken({ req, secret });
        if (sessionToken) return { token: sessionToken, source: "cookie" };
    } catch { }

    // 2) Authorization: Bearer
    const authHeader = req.headers.get?.("authorization") || req.headers.get?.("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
        const raw = authHeader.split(" ")[1];
        try {
            const decoded = jwt.verify(raw, secret);
            return { token: decoded, source: "bearer" };
        } catch { }
    }

    // 3) Fallback: cookie "access-token" (mode embed)
    const cookieHeader = req.headers.get?.("cookie") || req.headers.cookie || "";
    const m = cookieHeader.match(/(?:^|;\s*)access-token=([^;]+)/);
    if (m) {
        try {
            const raw = decodeURIComponent(m[1]);
            const decoded = jwt.verify(raw, secret);
            return { token: decoded, source: "cookie-access-token" };
        } catch { }
    }

    return { token: null, source: "none" };
}
