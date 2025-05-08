import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

export async function POST(req) {
    try {
        const { email, password } = await req.json();

        // Validasi input
        if (!email || !password) {
            return new Response(
                JSON.stringify({ message: "Email and password are required" }),
                { status: 400 }
            );
        }

        // Query untuk mencari user berdasarkan email
        const [users] = await db.query("SELECT * FROM users WHERE email = ?", [email]);

        // Cek jika user ditemukan
        if (users.length === 0) {
            return new Response(
                JSON.stringify({ message: "Invalid credentials" }),
                { status: 401 }
            );
        }

        const user = users[0];

        // Verifikasi password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return new Response(
                JSON.stringify({ message: "Invalid credentials" }),
                { status: 401 }
            );
        }

        // Generate JWT token dan sertakan role di dalam payload
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            JWT_SECRET,
            { expiresIn: "3d" }
        );

        // Gunakan URL dari variabel lingkungan untuk membuat URL login
        const loginUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/simulation?token=${token}`;

        return new Response(
            JSON.stringify({ message: "Login successful", url: loginUrl }),
            { status: 200 }
        );
    } catch (error) {
        console.error(error); // Log error untuk membantu debug
        return new Response(
            JSON.stringify({ message: "Internal server error" }),
            { status: 500 }
        );
    }
}
