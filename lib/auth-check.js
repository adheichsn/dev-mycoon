import jwt from "jsonwebtoken";

const SECRET = process.env.NEXTAUTH_SECRET;

function getTokenFromHeader(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    return authHeader.split(" ")[1];
}

export async function requireAdminFromToken(req) {
    try {
        if (!SECRET) throw new Error("Missing NEXTAUTH_SECRET");

        const token = getTokenFromHeader(req);
        if (!token) return null;

        const decoded = jwt.verify(token, SECRET);
        return decoded?.role === "admin" ? decoded : null;
    } catch (err) {
        console.error("requireAdminFromToken:", err.message);
        return null;
    }
}

export async function requireUserFromToken(req) {
    try {
        if (!SECRET) throw new Error("Missing NEXTAUTH_SECRET");

        const token = getTokenFromHeader(req);
        if (!token) return null;

        const decoded = jwt.verify(token, SECRET);
        return decoded?.id ? decoded : null;
    } catch (err) {
        console.error("requireUserFromToken:", err.message);
        return null;
    }
}

// Untuk fleksibilitas: slug = id atau JWT
export async function resolveUserId(slug, req) {
    if (/^\d+$/.test(slug)) return slug;

    try {
        const decoded = jwt.verify(slug, SECRET);
        return decoded?.id ?? null;
    } catch {
        const fallback = await requireUserFromToken(req);
        return fallback?.id ?? null;
    }
}
