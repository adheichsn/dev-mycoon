import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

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

    // Pastikan cek user ada atau tidak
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

// verifikasi token SSO
function verifySsoToken(token) {
    const ssoSecret = process.env.SSO_SHARED_SECRET;
    if (!ssoSecret) {
        throw new Error("Missing SSO_SHARED_SECRET");
    }
    try {
        const decoded = jwt.verify(token, ssoSecret, {
            algorithms: ["HS256"],
            issuer: process.env.SSO_EXPECTED_ISS || "mydigilearn",
            audience: process.env.SSO_EXPECTED_AUD || "smarteye",
        });
        if (!decoded) throw new Error("Cannot decode token");
        return decoded;
    } catch (err) {
        throw new Error("Invalid SSO JWT token: " + err.message);
    }
}

/** ============================
 * NextAuth
 * ============================ */
export const authOptions = {
    providers: [
        // === Login manual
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
                redirectUrl: { label: "Redirect Query", type: "text" }, // ex: "?event-tag=...&elearning-id=...&elearning-type=..."
            },
            async authorize(credentials) {
                const token = credentials?.token;
                if (!token) throw new Error("Missing SSO token");

                // 1) Verifikasi token dari issuer Web 1
                const decoded = verifySsoToken(token);
                // console.log("Decoded SSO token:", decoded);

                const email = decoded.email || decoded.sub;
                if (!email) throw new Error("SSO token missing email");

                const name = decoded.name || (email.includes("@") ? email.split("@")[0] : email);
                const nik = decoded.id || decoded.nik || null;
                const role = decoded.role || "user";
                const gender = decoded.gender || null;

                // 2) Ambil elearning params dari redirectUrl
                let elearningId = null, elearningType = null, eventTag = null;
                if (credentials.redirectUrl) {
                    const sp = new URLSearchParams(credentials.redirectUrl.replace(/^\?/, ""));
                    elearningId = sp.get("elearning-id");
                    elearningType = sp.get("elearning-type");
                    eventTag = sp.get("event-tag");
                }

                // 3) Upsert user lokal
                const user = await upsertUserFromSso({ email, name, externalRole: role, gender, nik });

                // 4) Return ke NextAuth (termasuk elearning params & access token agar bisa dipakai di callbacks)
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
                // Set informasi user terbaru
                token.id = user.id;
                token.name = user.name;
                token.email = user.email;
                token.role = user.role;
                token.profile_picture = user.profile_picture || null;

                // Token issuer (SSO) bila ada
                if (user.accessToken) token.accessToken = user.accessToken;

                // Simpan info elearning dari authorize("sso")
                token.elearningId = user.elearningId ?? token.elearningId ?? null;
                token.elearningType = user.elearningType ?? token.elearningType ?? null;
                token.eventTag = user.eventTag ?? token.eventTag ?? null;

                // Buat token internal app (boleh dipakai untuk panggil API internal)
                token.appToken = jwt.sign(
                    { id: user.id, email: user.email, role: user.role, sub: String(user.id) },
                    process.env.NEXTAUTH_SECRET,
                    { expiresIn: "3d" }
                );
            }
            return token;
        },

        async session({ session, token }) {
            // Tambahkan field ke session
            session.user.id = token.id;
            session.user.name = token.name;
            session.user.email = token.email;
            session.user.role = token.role;
            session.user.profile_picture = token.profile_picture || null;

            // Token internal & eksternal
            session.user.token = token.appToken || null;
            session.user.extToken = token.accessToken || null;

            // 🔧 EDIT: expose info elearning ke session (aktifkan)
            session.user.elearningId = token.elearningId || null;
            session.user.elearningType = token.elearningType || null;
            session.user.eventTag = token.eventTag || null;

            return session;
        },
    },

    pages: {
        signIn: "/pages/login",
        error: "/error",
    },
};

// Export handler (App Router)
const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
