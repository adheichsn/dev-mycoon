import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const credentialsLocal = CredentialsProvider({
    id: "credentials",
    name: "Credentials",
    credentials: {
        email: { label: "Email/NIK", type: "text" },
        password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
        const input = String(credentials.email || "").trim();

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

        const ok = await bcrypt.compare(credentials.password || "", user.password || "");
        if (!ok) throw new Error("Invalid password");

        return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            profile_picture: user.profile_picture || null,
            division: user.division_name || null,
            witel: user.witel_name || null,
        };
    },
});

const credentialsSSO = CredentialsProvider({
    id: "sso",
    name: "SSO",
    credentials: {
        token: { label: "JWT Token", type: "text" },
        email: { label: "Email", type: "text" },
        name: { label: "Name", type: "text" },
        nik: { label: "NIK", type: "text" },
        role: { label: "Role", type: "text" },
    },
    async authorize(credentials) {
        if (credentials?.token) {
            try {
                const decoded = jwt.verify(credentials.token, process.env.NEXTAUTH_SECRET);
                return {
                    id: decoded.id,
                    name: decoded.name,
                    email: decoded.email,
                    role: decoded.role,
                    accessToken: credentials.token,
                };
            } catch (e) {
                throw new Error("Invalid SSO token: " + e.message);
            }
        }
        if (process.env.NODE_ENV !== "production" && credentials.email && credentials.nik) {
            return { id: credentials.nik, name: credentials.name, email: credentials.email, role: credentials.role || "user" };
        }
        return null;
    },
});

export const authOptions = {
    providers: [credentialsLocal, credentialsSSO],
    secret: process.env.NEXTAUTH_SECRET,
    session: { strategy: "jwt", maxAge: 3 * 24 * 60 * 60 },

    callbacks: {
        async jwt({ token, user }) {
            if (user?.accessToken) {
                // SSO
                token.accessToken = user.accessToken;
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.mydigilearn_user_id = user.mydigilearn_user_id || null;
            } else if (user) {
                // Login lokal
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.profile_picture = user.profile_picture;
                token.division = user.division;
                token.witel = user.witel;
                token.mydigilearn_user_id = user.mydigilearn_user_id || null;

                token.accessToken = jwt.sign(
                    { id: user.id, email: user.email, role: user.role, sub: String(user.id) },
                    process.env.NEXTAUTH_SECRET,
                    { expiresIn: "3d" }
                );
            }
            return token;
        },

        async session({ session, token }) {
            session.user = session.user || {};
            session.user.id = token.id;
            session.user.name = token.name;
            session.user.email = token.email;
            session.user.role = token.role;
            session.user.profile_picture = token.profile_picture;
            session.user.division = token.division;
            session.user.witel = token.witel;
            session.user.token = token.accessToken;
            session.user.mydigilearn_user_id = token.mydigilearn_user_id || null;
            return session;
        },

        // HAPUS redirect callback server — kita handle redirect di client setelah login.
    },

    pages: {
        signIn: "/pages/login",
        error: "/error",
    },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
