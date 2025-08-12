import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export const authOptions = {
    providers: [
        // 👉 Credentials (Login Manual)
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
                        WHERE users.email = ?`,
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

        // 👉 SSO Provider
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
                // ✅ Validasi token SSO
                if (credentials?.token) {
                    try {
                        const decoded = jwt.verify(credentials.token, process.env.NEXTAUTH_SECRET);
                        console.log("Decoded Token: ", decoded);

                        // Handling query params (elearning data)
                        const queryParams = new URLSearchParams(credentials.redirectUrl);
                        const elearningId = queryParams.get("elearning-id");
                        const elearningType = queryParams.get("elearning-type");
                        const eventTag = queryParams.get("event-tag");

                        if (!elearningId || !elearningType || !eventTag) {
                            console.log("Missing query params:", { elearningId, elearningType, eventTag });
                            throw new Error("Missing elearning or event tag in query parameters");
                        }

                        return {
                            id: decoded.id,
                            name: decoded.name,
                            email: decoded.email,
                            role: decoded.role,
                            accessToken: credentials.token,
                            elearningId,
                            elearningType,
                            eventTag,
                        };
                    } catch (err) {
                        console.log("Error decoding JWT:", err);
                        throw new Error("Invalid SSO token: " + err.message);
                    }
                }

                // ✅ Fallback dev login (for non-production)
                if (process.env.NODE_ENV !== "production" && credentials.email && credentials.nik) {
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
        maxAge: 3 * 24 * 60 * 60, // 3 days
    },

    callbacks: {
        async jwt({ token, user }) {
            // ✅ Login from SSO (token from external)
            if (user?.accessToken) {
                token.accessToken = user.accessToken;
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.elearningId = user.elearningId || null;
                token.elearningType = user.elearningType || null;
                token.eventTag = user.eventTag || null;
            }
            // ✅ Login manually (generate JWT for local use)
            else if (user) {
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.profile_picture = user.profile_picture;
                token.division = user.division;
                token.witel = user.witel;

                // Simpan token untuk session
                token.accessToken = jwt.sign(
                    {
                        id: user.id,
                        email: user.email,
                        role: user.role,
                        sub: user.id?.toString(),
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
            session.user.division = token.division;
            session.user.witel = token.witel;
            session.user.token = token.accessToken;

            // Add elearning info to session
            session.user.elearningId = token.elearningId || null;
            session.user.elearningType = token.elearningType || null;
            session.user.eventTag = token.eventTag || null;

            return session;
        },
    },

    pages: {
        signIn: "/pages/login",  // Custom login page
        error: "/error",
    },
};

// 👇 Export handler
const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
