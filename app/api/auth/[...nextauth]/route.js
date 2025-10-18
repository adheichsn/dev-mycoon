// app/api/auth/[...nextauth]/route.js
import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const isProd = process.env.NODE_ENV === "production";

// ---------- LOCAL CREDENTIALS (email/NIK + password) ----------
const credentialsLocal = CredentialsProvider({
    id: "credentials",
    name: "Credentials",
    credentials: {
        email: { label: "Email/NIK", type: "text" },
        password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
        const raw = String(credentials?.email || "").trim();
        if (!raw) throw new Error("Email/NIK wajib diisi");

        // Normalisasi kandidat NIK
        const nikCandidate = raw.replace(/\s+/g, "");
        const isNik = /^[0-9]{6,}$/.test(nikCandidate); // sesuaikan kebutuhan

        let rows;

        if (isNik) {
            // Cari by NIK, prioritaskan non-SSO
            [rows] = await db.query(
                `SELECT users.*, divisions.name AS division_name, witels.name AS witel_name
         FROM users
         LEFT JOIN divisions ON users.division_id = divisions.id
         LEFT JOIN witels ON users.witel_id = witels.id
         WHERE users.nik = ?
         ORDER BY users.is_sso ASC, users.id DESC
         LIMIT 1`,
                [nikCandidate]
            );
        } else {
            // Cari by email (case-insensitive)
            [rows] = await db.query(
                `SELECT users.*, divisions.name AS division_name, witels.name AS witel_name
         FROM users
         LEFT JOIN divisions ON users.division_id = divisions.id
         LEFT JOIN witels ON users.witel_id = witels.id
         WHERE LOWER(users.email) = LOWER(?)
         LIMIT 1`,
                [raw]
            );
        }

        if (rows.length === 0) throw new Error("User not found");
        const user = rows[0];

        // Kalau akun SSO tapi tidak punya password hash valid, blok manual login
        const hasHashedPassword = typeof user.password === "string" && user.password.startsWith("$2");
        if (user.is_sso && !hasHashedPassword) {
            throw new Error("Akun SSO. Silakan login via SSO.");
        }

        const ok = await bcrypt.compare(String(credentials?.password || ""), user.password || "");
        if (!ok) throw new Error("Invalid password");

        return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            profile_picture: user.profile_picture || null,
            division: user.division_name || null,
            witel: user.witel_name || null,
            mydigilearn_user_id: user.mydigilearn_user_id || null,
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
            const decoded = jwt.verify(credentials.token, process.env.NEXTAUTH_SECRET);
            return {
                id: decoded.id,
                name: decoded.name,
                email: decoded.email,
                role: decoded.role,
                mydigilearn_user_id: decoded.mydigilearn_user_id || null,
                accessToken: credentials.token,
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

    // Penting untuk iframe: cookie harus SameSite=None (di production)
    cookies: {
        sessionToken: {
            name: isProd ? "__Secure-next-auth.session-token" : "next-auth.session-token",
            options: {
                httpOnly: true,
                sameSite: isProd ? "none" : "lax",
                secure: isProd,
                path: "/",
            },
        },
        csrfToken: {
            name: isProd ? "__Host-next-auth.csrf-token" : "next-auth.csrf-token",
            options: {
                sameSite: isProd ? "none" : "lax",
                secure: isProd,
                path: "/",
            },
        },
    },

    callbacks: {
        async jwt({ token, user }) {
            // Login via SSO
            if (user?.accessToken) {
                token.accessToken = user.accessToken;
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.mydigilearn_user_id = user.mydigilearn_user_id || null;
                return token;
            }

            // Login lokal
            if (user) {
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.profile_picture = user.profile_picture || null;
                token.division = user.division || null;
                token.witel = user.witel || null;
                token.mydigilearn_user_id = user.mydigilearn_user_id || null;

                token.accessToken = jwt.sign(
                    { id: user.id, email: user.email, role: user.role, sub: String(user.id) },
                    process.env.NEXTAUTH_SECRET,
                    { expiresIn: "3d" }
                );
                return token;
            }

            return token;
        },

        async session({ session, token }) {
            session.user = session.user || {};
            session.user.id = token.id;
            session.user.name = token.name;
            session.user.email = token.email;
            session.user.role = token.role;
            session.user.profile_picture = token.profile_picture || null;
            session.user.division = token.division || null;
            session.user.witel = token.witel || null;
            session.user.token = token.accessToken || null;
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
