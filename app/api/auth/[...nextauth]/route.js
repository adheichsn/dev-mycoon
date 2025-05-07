import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export const authOptions = {
    providers: [
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "text", placeholder: "your-email@example.com" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
                const [rows] = await db.query("SELECT * FROM users WHERE email = ?", [credentials.email]);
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
                };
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
            if (user) {
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.profile_picture = user.profile_picture || null;

                // Tambahkan token JWT custom
                token.token = jwt.sign(
                    {
                        id: user.id,
                        name: user.name,
                        email: user.email,
                        role: user.role,
                    },
                    process.env.NEXTAUTH_SECRET,
                    { expiresIn: "3d" }
                );
            }

            return token;
        },

        async session({ session, token }) {
            session.user.id = token.id;
            session.user.name = token.name;
            session.user.email = token.email;
            session.user.role = token.role;
            session.user.profile_picture = token.profile_picture;
            session.user.token = token.token;
            session.token = token;
            session.token = jwt.sign(token, process.env.NEXTAUTH_SECRET);
            return session;
        },
    },

    pages: {
        signIn: "/pages/login",
        error: "/error",
    },
};

const handler = NextAuth(authOptions);
export const GET = handler;
export const POST = handler;
