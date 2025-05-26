import { db } from "@/lib/db";
import bcrypt from "bcryptjs";

export async function POST(req) {
    try {
        const { name, email, password, division_id, witel_id, gender = "none" } = await req.json();

        if (!name || !email || !password || !division_id || !witel_id) {
            return new Response(JSON.stringify({ message: "All fields are required" }), {
                status: 400,
                headers: { "Content-Type": "application/json" },
            });
        }

        if (password.length < 8) {
            return new Response(JSON.stringify({ message: "Password must be at least 8 characters long" }), {
                status: 400,
                headers: { "Content-Type": "application/json" },
            });
        }

        const [existingUser] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
        if (existingUser.length > 0) {
            return new Response(JSON.stringify({ message: "Email already exists" }), {
                status: 400,
                headers: { "Content-Type": "application/json" },
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.query(
            `INSERT INTO users 
        (name, email, password, division_id, witel_id, gender) 
       VALUES (?, ?, ?, ?, ?, ?)`,
            [name, email, hashedPassword, division_id, witel_id, gender]
        );

        return new Response(JSON.stringify({ message: "User registered successfully" }), {
            status: 201,
            headers: { "Content-Type": "application/json" },
        });
    } catch (error) {
        console.error("Registration error:", error);
        return new Response(JSON.stringify({ message: "Internal server error" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    }
}
