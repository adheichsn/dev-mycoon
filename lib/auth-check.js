// /lib/auth-check.js
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";

const JWT_SECRET = process.env.NEXTAUTH_SECRET;

export async function requireAdminFromToken(req) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;

    const token = authHeader.split(" ")[1];
    try {
        const decoded = jwt.verify(token, JWT_SECRET);

        const [rows] = await db.query("SELECT id, role FROM users WHERE id = ?", [decoded.id]);
        if (!rows.length || rows[0].role !== "admin") return null;

        return { id: decoded.id, role: decoded.role };
    } catch {
        return null;
    }
}
