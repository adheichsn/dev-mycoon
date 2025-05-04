import jwt from "jsonwebtoken";

const SECRET = process.env.NEXTAUTH_SECRET;

export async function requireAdminFromToken(req) {
    try {
        const authHeader = req.headers.get("authorization");
        if (!authHeader || !authHeader.startsWith("Bearer ")) return null;

        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, SECRET);

        if (decoded?.role !== "admin") return null;

        return decoded;
    } catch (err) {
        console.error("Token error:", err.message);
        return null;
    }
}
