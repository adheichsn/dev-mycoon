import { db } from "@/lib/db";
import bcrypt from "bcryptjs";

export async function POST(req) {
    try {
        const { token, password } = await req.json();
        if (!token || !password) {
            return Response.json({ message: "Password must be filled in." }, { status: 400 });
        }

        const [rows] = await db.query(
            "SELECT * FROM users WHERE reset_token = ? AND reset_token_expiry > NOW()",
            [token]
        );

        if (rows.length === 0) {
            return Response.json({ message: "Token is invalid or expired." }, { status: 400 });
        }

        const user = rows[0];
        const hashedPassword = await bcrypt.hash(password, 10);

        await db.query(
            "UPDATE users SET password = ?, reset_token = NULL, reset_token_expiry = NULL WHERE id = ?",
            [hashedPassword, user.id]
        );

        return Response.json({ message: "Password updated successfully." });
    } catch (error) {
        console.error("Error saat reset password:", error);
        return Response.json({ message: "Terjadi kesalahan server." }, { status: 500 });
    }
}
