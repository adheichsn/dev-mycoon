import crypto from "crypto";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";

export async function POST(req) {
    try {
        const { searchParams, origin } = new URL(req.url);
        const wantRedirect = searchParams.get("redirect") === "1";
        const hasCallback = searchParams.has("callbackUrl");
        const callbackUrl = hasCallback ? searchParams.get("callbackUrl") : null;
        const eventTag = searchParams.get("event-tag");
        const elearnId = searchParams.get("elearning-id");
        const elearnType = searchParams.get("elearning-type");

        let body = {};
        try {
            body = await req.json();
        } catch (_) {
            body = {};
        }

        // ====== MODE TOKEN-ONLY (tanpa username/password) ======
        if (body && body.token) {
            const qp = new URLSearchParams();
            qp.set("token", body.token);
            if (eventTag) qp.set("event-tag", eventTag);
            if (elearnId) qp.set("elearning-id", elearnId);
            if (elearnType) qp.set("elearning-type", elearnType);
            if (callbackUrl) qp.set("callbackUrl", callbackUrl);

            return new Response(null, {
                status: 302,
                headers: {
                    Location: `${origin}/sso?${qp.toString()}`,
                    "Cache-Control": "no-store",
                },
            });
        }

        // ====== MODE USERNAME/PASSWORD ======
        const loginId = ((body.username ?? body.email ?? body.nik ?? "") + "").trim();
        const password = (body.password ?? "") + "";

        if (!loginId) {
            return Response.json(
                { message: '"username" / "email" / "nik" is required' },
                { status: 400 }
            );
        }
        if (!password) {
            return Response.json({ message: "Password is required" }, { status: 400 });
        }

        // AES-256-CBC butuh key 32 byte → derive dari env pakai sha256 biar pasti 32 byte
        const secretStr = process.env.SSO_SECRET_KEY || "";
        const secretKey = crypto.createHash("sha256").update(secretStr, "utf8").digest(); // 32 bytes
        const iv = Buffer.alloc(16, 0);
        const cipher = crypto.createCipheriv("aes-256-cbc", secretKey, iv);
        let encrypted = cipher.update(password, "utf8", "hex");
        encrypted += cipher.final("hex");

        // External SSO API
        const apiBaseUrl = (process.env.SSO_API_BASE_URL || "").replace(/\/+$/, "");
        const rawToken = (process.env.EXTERNAL_API_TOKEN || "").trim();
        const authHeader = rawToken.toLowerCase().startsWith("bearer ") ? rawToken : `Bearer ${rawToken}`;

        // payload dinamis
        const payload = { password: encrypted };
        if (body.email) payload.email = loginId;
        else if (body.nik) payload.nik = loginId;
        else payload.username = loginId;

        const response = await fetch(`${apiBaseUrl}/v1/external/login-sso`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": authHeader,
            },
            body: JSON.stringify(payload),
            cache: "no-store",
        });

        const rawText = await response.text();
        let data = null;
        try { data = JSON.parse(rawText); } catch (_) { }

        if (!response.ok) {
            console.error("SSO error detail:", {
                status: response.status,
                responseText: (rawText || "").slice(0, 800),
            });
            return Response.json(
                { message: (data && (data.message || data.error)) || rawText || "SSO Login failed" },
                { status: response.status }
            );
        }

        // mapping user eksternal
        const extUser = (data && data.data) || {};
        const email = extUser.email;
        const name = extUser.name;
        const nik = extUser.nik || null;

        let gender = extUser.gender || "";
        gender = gender === "MALE" ? "PRIA" : gender === "FEMALE" ? "WANITA" : "none";

        const [rows] = await db.query("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
        let user;
        if (rows.length > 0) {
            user = rows[0];
            if (user.gender !== gender) {
                await db.query("UPDATE users SET gender = ? WHERE id = ?", [gender, user.id]);
                user.gender = gender;
            }
        } else {
            await db.query(
                `INSERT INTO users (name, email, password, role, is_sso, gender, nik)
                    VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [name, email, "", "user", 1, gender, nik]
            );
            const [newRows] = await db.query("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
            user = newRows[0];
        }

        const userId = user && user.id;
        try {
            const externalRole = extUser && extUser.role ? extUser.role : null;
            if (eventTag || elearnId || elearnType || externalRole) {
                await db.query(
                    `INSERT INTO elearning_events
                        (user_id, event_tag, elearning_id, elearning_type, external_role, source)
                        VALUES (?, ?, ?, ?, ?, 'sso')`,
                    [userId, eventTag || null, elearnId || null, elearnType || null, externalRole]
                );
            }
        } catch (e) {
            console.warn("Failed to insert elearning_events:", e && e.message ? e.message : e);
        }

        if (!userId) {
            return Response.json({ message: "User ID not found after SSO login" }, { status: 500 });
        }

        // Token internal aplikasi (dipakai oleh /sso → NextAuth provider sso akan verify dengan NEXTAUTH_SECRET)
        const jwtToken = jwt.sign(
            { id: userId, email: user.email, name: user.name, role: user.role },
            process.env.NEXTAUTH_SECRET,
            { expiresIn: "3d" }
        );

        if (wantRedirect || hasCallback) {
            const qp = new URLSearchParams();
            qp.set("token", jwtToken);
            if (eventTag) qp.set("event-tag", eventTag);
            if (elearnId) qp.set("elearning-id", elearnId);
            if (elearnType) qp.set("elearning-type", elearnType);
            if (callbackUrl) qp.set("callbackUrl", callbackUrl);

            return new Response(null, {
                status: 302,
                headers: {
                    Location: `${origin}/sso?${qp.toString()}`,
                    "Cache-Control": "no-store",
                },
            });
        }

        // JSON mode
        return Response.json({
            success: true,
            data: {
                id: userId,
                email: user.email,
                name: user.name,
                role: user.role,
                nik: user.nik,
                gender: user.gender,
                token: jwtToken,
            },
        });
    } catch (err) {
        console.error("SSO login error:", err);
        return Response.json({ message: "Internal Server Error during SSO" }, { status: 500 });
    }
}
