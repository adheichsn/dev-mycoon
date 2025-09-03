// app/api/auth/[...nextauth]/route.js
import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { ensureGBLUser } from "@/lib/gblClient";

/** ============================
 * Helpers
 * ============================ */
function mapExternalRole(role) {
    if (!role) return "user";
    const r = String(role).toLowerCase();
    if (r === "digistar") return "user";
    return r;
}

async function upsertUserFromSso({ email, name, externalRole, gender, nik }) {
    // normalisasi gender
    let g = "none";
    const gUp = (gender || "").toString().toUpperCase();
    if (gUp === "MALE" || gUp === "PRIA") g = "PRIA";
    else if (gUp === "FEMALE" || gUp === "WANITA") g = "WANITA";

    const role = mapExternalRole(externalRole);

    // cek user
    const [rows] = await db.query("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
    if (rows.length > 0) {
        const user = rows[0];
        const updates = [];
        const params = [];

        if (name && user.name !== name) { updates.push("name = ?"); params.push(name); }
        if (user.role !== role) { updates.push("role = ?"); params.push(role); }
        if (user.gender !== g) { updates.push("gender = ?"); params.push(g); }
        if (!user.nik && nik) { updates.push("nik = ?"); params.push(nik); }

        if (updates.length) {
            params.push(user.id);
            await db.query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, params);
        }
        return { ...user, name: name || user.name, role, gender: g, nik: user.nik || nik || null };
    }

    await db.query(
        `INSERT INTO users (name, email, password, role, is_sso, gender, nik)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [name || email, email, "", role, 1, g, nik || null]
    );
    const [newRows] = await db.query("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
    return newRows[0];
}

function verifySsoToken(token) {
    const secret = process.env.NEXTAUTH_SECRET;
    if (!secret) throw new Error("Missing NEXTAUTH_SECRET");
    try {
        return jwt.verify(token, secret, {
            algorithms: [process.env.SSO_JWT_ALG || "HS256"],
            issuer: process.env.SSO_EXPECT_ISS || undefined,
            audience: process.env.SSO_EXPECT_AUD || undefined,
        });
    } catch (err) {
        throw new Error("Invalid SSO JWT token: " + err.message);
    }
}

/** ============================
 * NextAuth
 * ============================ */
export const authOptions = {
    providers: [
        // === Login manual (email/password)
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
           WHERE users.email = ? LIMIT 1`,
                    [credentials.email]
                );

                if (rows.length === 0) throw new Error("User not found");

                const user = rows[0];
                const isValid = await bcrypt.compare(credentials.password, user.password || "");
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

        // === SSO (token di URL) ===
        CredentialsProvider({
            id: "sso",
            name: "SSO",
            credentials: {
                token: { label: "JWT Token", type: "text" },

                // opsional: bisa dikirim langsung dari /sso page
                eventTag: { label: "event-tag", type: "text" },
                elearnId: { label: "elearning-id", type: "text" },
                elearnType: { label: "elearning-type", type: "text" },

                // opsional cara lama: kirim semua query sebagai string
                redirectUrl: { label: "Redirect Query", type: "text" },
            },
            async authorize(credentials) {
                const token = credentials?.token;
                if (!token) throw new Error("Missing SSO token");

                // 1) Verifikasi token
                const decoded = verifySsoToken(token);

                const email = decoded.email || decoded.sub;
                if (!email) throw new Error("SSO token missing email");

                const name = decoded.name || (email.includes("@") ? email.split("@")[0] : email);
                const nik = decoded.id || decoded.nik || null;
                const role = decoded.role || "user";
                const gender = decoded.gender || null;

                // 2) Elearning params
                let eventTag = credentials?.eventTag ?? null;
                let elearningId = credentials?.elearnId ?? null;
                let elearningType = credentials?.elearnType ?? null;

                if ((!eventTag || !elearningId || !elearningType) && credentials?.redirectUrl) {
                    const sp = new URLSearchParams(String(credentials.redirectUrl).replace(/^\?/, ""));
                    eventTag = eventTag ?? sp.get("event-tag");
                    elearningId = elearningId ?? sp.get("elearning-id");
                    elearningType = elearningType ?? sp.get("elearning-type");
                }

                // 3) Upsert user lokal
                const user = await upsertUserFromSso({ email, name, externalRole: role, gender, nik });

                // 3b) JIT ke GBL (fallback)
                try {
                    await ensureGBLUser({
                        email,
                        name,
                        role: mapExternalRole(role),
                        gender,
                        nik,
                        meta: { origin: "JIT_SSO" }
                    });
                } catch (e) {
                    console.warn("JIT ensureGBLUser failed:", e?.message || e);
                }

                // 4) Return ke NextAuth
                return {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    profile_picture: user.profile_picture || null,
                    accessToken: token,
                    elearningId,
                    elearningType,
                    eventTag,
                };
            },
        }),
    ],

    secret: process.env.NEXTAUTH_SECRET,

    session: {
        strategy: "jwt",
        maxAge: 3 * 24 * 60 * 60, // 3 hari
    },

    callbacks: {
        async jwt({ token, user }) {
            if (user) {
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.profile_picture = user.profile_picture || null;

                if (user.accessToken) token.accessToken = user.accessToken;

                // elearning params
                token.elearningId = user.elearningId ?? token.elearningId ?? null;
                token.elearningType = user.elearningType ?? token.elearningType ?? null;
                token.eventTag = user.eventTag ?? token.eventTag ?? null;

                // token internal app
                token.appToken = jwt.sign(
                    { id: user.id, email: user.email, role: user.role, sub: String(user.id) },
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
            session.user.profile_picture = token.profile_picture || null;

            // token internal (app) & bridge token dari SSO
            session.user.token = token.appToken || null;
            session.user.extToken = token.accessToken || null;
            session.user.accessToken = token.accessToken || null;

            // expose elearning
            session.user.elearningId = token.elearningId || null;
            session.user.elearningType = token.elearningType || null;
            session.user.eventTag = token.eventTag || null;

            return session;
        }
    },

    pages: {
        signIn: "/pages/login",
        error: "/error",
    },

    // agar cookie bisa bekerja di iframe (third-party context)
    useSecureCookies: true,
    cookies: {
        sessionToken: {
            name: process.env.NODE_ENV === "production"
                ? "__Secure-next-auth.session-token"
                : "next-auth.session-token",
            options: {
                httpOnly: true,
                sameSite: "none",
                secure: true,
                path: "/",
            },
        },
        csrfToken: {
            name: "next-auth.csrf-token",
            options: { sameSite: "none", secure: true, path: "/" },
        },
        callbackUrl: {
            name: "next-auth.callback-url",
            options: { sameSite: "none", secure: true, path: "/" },
        },
        state: {
            name: "next-auth.state",
            options: { sameSite: "none", secure: true, path: "/" },
        },
    },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
