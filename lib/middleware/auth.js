import { getToken } from "next-auth/jwt";

export async function requireAdmin(req) {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

    if (!token || token.role !== "admin") {
        return null;
    }

    return token;
}

export async function requireAuth(req) {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

    if (!token) {
        return null;
    }

    return token;
}
