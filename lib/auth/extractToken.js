import { getToken } from "next-auth/jwt";
import jwt from "jsonwebtoken";

export async function extractAuthToken(req) {
    const secret = process.env.NEXTAUTH_SECRET;

    // 1) Coba cookie NextAuth
    const sessionToken = await getToken({ req, secret });
    if (sessionToken) return { token: sessionToken, source: "cookie" };

    // 2) Fallback: Bearer
    const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
        const raw = authHeader.split(" ")[1];
        try {
            const decoded = jwt.verify(raw, secret);
            return { token: decoded, source: "bearer" };
        } catch (e) {
            return { token: null, source: "bearer", error: "invalid" };
        }
    }

    return { token: null, source: "none" };
}
