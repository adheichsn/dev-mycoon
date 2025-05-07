import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";

export const authOptions = {
    providers: [
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "email" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
                const { email, password } = credentials;

                const [users] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
                if (users.length === 0) throw new Error("Email not found");

                const user = users[0];
                const isValid = await bcrypt.compare(password, user.password);
                if (!isValid) throw new Error("Incorrect password");

                return {
                    id: user.id,
                    email: user.email,
                    role: user.role,
                };
            },
        }),
    ],
    callbacks: {
        async jwt({ token, user }) {
            if (user) {
                token.role = user.role;
            }
            return token;
        },
        async session({ session, token }) {
            session.user.role = token.role;
            return session;
        },
    },
    pages: {
        signIn: "/pages/login", // custom login page
    },
    secret: process.env.JWT_SECRET,
};

export default NextAuth(authOptions);
