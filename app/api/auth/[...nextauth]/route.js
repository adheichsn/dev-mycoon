// /app/api/auth/[...nextauth]/route.js
import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// ---------- LOCAL CREDENTIALS (email/NIK + password) ----------
const credentialsLocal = CredentialsProvider({
    id: "credentials",
    name: "Credentials",
    credentials: {
        email: { label: "Email/NIK", type: "text" },
        password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
        const input = String(credentials?.email || "").trim();
        if (!input) throw new Error("Email/NIK wajib diisi");

        const [rows] = await db.query(
            `SELECT users.*, divisions.name AS division_name, witels.name AS witel_name
       FROM users
       LEFT JOIN divisions ON users.division_id = divisions.id
       LEFT JOIN witels ON users.witel_id = witels.id
       WHERE (users.email = ? OR users.nik = ?)
       LIMIT 1`,
            [input, input]
        );

        if (rows.length === 0) throw new Error("User not found");
        const user = rows[0];

        if (user.is_sso) throw new Error("Akun SSO. Silakan login via SSO.");

        const ok = await bcrypt.compare(String(credentials?.password || ""), user.password || "");
        if (!ok) throw new Error("Invalid password");

        // Kembalikan field yang dibutuhkan callbacks
        return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            profile_picture: user.profile_picture || null,
            division: user.division_name || null,
            witel: user.witel_name || null,
            mydigilearn_user_id: user.mydigilearn_user_id || null, // <- penting agar konsisten
        };
    },
});

// ---------- SSO (pakai internal token dari /api/auth/sso-login) ----------
const credentialsSSO = CredentialsProvider({
    id: "sso",
    name: "SSO",
    credentials: {
        token: { label: "JWT Token", type: "text" },
    },
    async authorize(credentials) {
        if (!credentials?.token) return null;
        try {
            // Verifikasi internal token yang dibuat endpoint sso-login
            const decoded = jwt.verify(credentials.token, process.env.NEXTAUTH_SECRET);
            return {
                id: decoded.id,
                name: decoded.name,
                email: decoded.email,
                role: decoded.role,
                mydigilearn_user_id: decoded.mydigilearn_user_id || null, // <- kunci
                accessToken: credentials.token, // simpan untuk dipakai di client/API internal
            };
        } catch (e) {
            throw new Error("Invalid SSO token: " + e.message);
        }
    },
});

export const authOptions = {
    providers: [credentialsLocal, credentialsSSO],
    secret: process.env.NEXTAUTH_SECRET,
    session: { strategy: "jwt", maxAge: 3 * 24 * 60 * 60 },

    callbacks: {
        async jwt({ token, user }) {
            // Login via SSO (punya accessToken dari authorize)
            if (user?.accessToken) {
                token.accessToken = user.accessToken;
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.mydigilearn_user_id = user.mydigilearn_user_id || null;
                return token;
            }

            // Login lokal (user ada hanya di saat sign-in pertama kali)
            if (user) {
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.profile_picture = user.profile_picture || null;
                token.division = user.division || null;
                token.witel = user.witel || null;
                token.mydigilearn_user_id = user.mydigilearn_user_id || null;

                // Buat accessToken internal utk dipakai fetch API dari client
                token.accessToken = jwt.sign(
                    { id: user.id, email: user.email, role: user.role, sub: String(user.id) },
                    process.env.NEXTAUTH_SECRET,
                    { expiresIn: "3d" }
                );
                return token;
            }

            // Bukan fase sign-in: kembalikan token apa adanya
            return token;
        },

        async session({ session, token }) {
            // Susun shape session.user yang dipakai app kamu
            session.user = session.user || {};
            session.user.id = token.id;
            session.user.name = token.name;
            session.user.email = token.email;
            session.user.role = token.role;
            session.user.profile_picture = token.profile_picture || null;
            session.user.division = token.division || null;
            session.user.witel = token.witel || null;
            session.user.token = token.accessToken || null; // dipakai client (localStorage)
            session.user.mydigilearn_user_id = token.mydigilearn_user_id || null;
            return session;
        },
    },

    pages: {
        signIn: "/pages/login",
        error: "/error",
    },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
