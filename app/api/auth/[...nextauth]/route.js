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
                email: { label: "Email", type: "text" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
                const [rows] = await db.query(
                    `
                    SELECT users.*, 
                    divisions.name AS division_name,
                    witels.name AS witel_name
                    FROM users
                    LEFT JOIN divisions ON users.division_id = divisions.id
                    LEFT JOIN witels ON users.witel_id = witels.id
                    WHERE users.email = ?
                    `,
                    [credentials.email]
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
    ],
    secret: process.env.NEXTAUTH_SECRET,
    session: {
        strategy: "jwt",
        maxAge: 3 * 24 * 60 * 60,
    },
    callbacks: {
        // Di callback jwt()
        async jwt({ token, user }) {
            if (user) {
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.profile_picture = user.profile_picture;
                token.division = user.division;
                token.customToken = jwt.sign(
                    { id: user.id, email: user.email, role: user.role },
                    process.env.NEXTAUTH_SECRET,
                    { expiresIn: '3d' }
                );
            } else {
                const [rows] = await db.query(
                    `SELECT users.*, divisions.name AS division_name
                    FROM users
                    LEFT JOIN divisions ON users.division_id = divisions.id
                    WHERE users.id = ?`,
                    [token.id]
                );
                const freshUser = rows?.[0];
                if (freshUser) {
                    token.name = freshUser.name;
                    token.email = freshUser.email;
                    token.role = freshUser.role;
                    token.profile_picture = freshUser.profile_picture;
                    token.division = freshUser.division_name;
                    token.customToken = jwt.sign(
                        { id: token.id, email: freshUser.email, role: freshUser.role },
                        process.env.NEXTAUTH_SECRET,
                        { expiresIn: '3d' }
                    );
                }
            }
            return token;
        },

        // callback session()
        async session({ session, token }) {
            session.user.id = token.id;
            session.user.name = token.name;
            session.user.email = token.email;
            session.user.role = token.role;
            session.user.profile_picture = token.profile_picture;
            session.user.token = token.customToken ?? null;
            session.user.division = token.division;
            return session;
        }
    },
    
    pages: {
        signIn: "/pages/login",
        error: "/error",
    },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
