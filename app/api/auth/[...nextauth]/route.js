import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export const authOptions = {
    providers: [
        CredentialsProvider({
            id: "credentials",
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "text" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
                const [rows] = await db.query(
                    `SELECT users.*, divisions.name AS division_name, witels.name AS witel_name
                        FROM users
                        LEFT JOIN divisions ON users.division_id = divisions.id
                        LEFT JOIN witels ON users.witel_id = witels.id
                        WHERE users.email = ?`, [credentials.email]
                );
                if (rows.length === 0) throw new Error("User not found");
                const user = rows[0];
                const isValid = await bcrypt.compare(credentials.password, user.password);
                if (!isValid) throw new Error("Invalid password");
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
        }),
        CredentialsProvider({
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
                            token: credentials.token,
                        };
                    } catch (err) {
                        throw new Error("Invalid SSO token: " + err.message);
                    }
                }
                // Fallback untuk dev tanpa token (sebaiknya tidak dipakai di production)
                if (credentials.email && credentials.nik) {
                    return {
                        id: credentials.nik,
                        name: credentials.name,
                        email: credentials.email,
                        role: credentials.role || "user",
                    };
                }
                return null;
            },
        }),
    ],
    secret: process.env.NEXTAUTH_SECRET,
    session: {
        strategy: "jwt",
        maxAge: 3 * 24 * 60 * 60,
    },
    callbacks: {
        async jwt({ token, user }) {
            // -- Handle SSO: Simpan JWT asli ke token.token
            if (user?.token) {
                token.token = user.token;
                const decoded = jwt.verify(user.token, process.env.NEXTAUTH_SECRET);
                token.id = decoded.id;
                token.name = decoded.name;
                token.email = decoded.email;
                token.role = decoded.role;
            } else if (user) {
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.profile_picture = user.profile_picture;
                token.division = user.division;
                token.witel = user.witel;
                // Buat customToken jika belum ada
                if (!token.customToken) {
                    token.customToken = jwt.sign(
                        {
                            id: user.id,
                            email: user.email,
                            role: user.role,
                            sub: user.id?.toString() || user.nik?.toString()
                        },
                        process.env.NEXTAUTH_SECRET,
                        { expiresIn: "3d" }
                    );
                }
            }
            return token;
        },
        async session({ session, token }) {
            session.user.id = token.id;
            session.user.name = token.name;
            session.user.email = token.email;
            session.user.role = token.role;
            session.user.profile_picture = token.profile_picture;
            session.user.division = token.division;
            session.user.witel = token.witel;
            session.user.token = token.token ?? token.customToken ?? null;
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
