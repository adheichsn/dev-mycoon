import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { db } from "@/lib/db";

function parseScore(v) {
    if (v == null) return null;
    const n = Number(String(v).trim().replace(",", "."));
    return Number.isFinite(n) ? n : null;
}

export async function POST(req) {
    try {
        const { searchParams, origin } = new URL(req.url);
        const wantRedirect = searchParams.get("redirect") === "1";
        const hasCallback = searchParams.has("callbackUrl");
        const callbackUrl = hasCallback ? searchParams.get("callbackUrl") : null;

        // konteks e-learning dari query
        const eventTag = searchParams.get("event-tag") || null;
        const elearnId = searchParams.get("elearning-id") || null;
        const elearnType = searchParams.get("elearning-type") || null;
        const score = parseScore(searchParams.get("score"));

        const body = await req.json();
        const loginId = (body?.username ?? body?.email ?? body?.nik ?? "").toString().trim();
        const password = (body?.password ?? "").toString();

        if (!loginId) return Response.json({ message: "\"username\" is required (or send 'email' / 'nik')" }, { status: 400 });
        if (!password) return Response.json({ message: "Password is required" }, { status: 400 });

        // encrypt password (dipertahankan sesuai perilaku sebelumnya)
        const secretKey = process.env.SSO_SECRET_KEY;
        const iv = Buffer.alloc(16, 0);
        const cipher = crypto.createCipheriv('aes-256-cbc', secretKey, iv);
        let encrypted = cipher.update(password, 'utf8', 'hex');
        encrypted += cipher.final('hex');

        // call API SSO eksternal
        const apiBaseUrl = (process.env.SSO_API_BASE_URL || "").replace(/\/+$/, "");
        const rawToken = (process.env.EXTERNAL_API_TOKEN || "").trim();
        const authHeader = rawToken.toLowerCase().startsWith("bearer ") ? rawToken : `Bearer ${rawToken}`;

        const response = await fetch(`${apiBaseUrl}/v1/external/login-sso`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": authHeader },
            body: JSON.stringify({ username: loginId, password: encrypted }),
            cache: "no-store",
        });

        const rawText = await response.text();
        let data; try { data = JSON.parse(rawText); } catch { data = null; }
        if (!response.ok) {
            console.error("SSO error detail:", { status: response.status, responseText: (rawText || "").slice(0, 800) });
            return Response.json({ message: (data && (data.message || data.error)) || rawText || "SSO Login failed" }, { status: response.status });
        }

        // mapping & sinkron user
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
                `INSERT INTO users (name, email, password, role, is_sso, gender, nik) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [name, email, '', 'user', 1, gender, nik]
            );
            const [newRows] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
            user = newRows[0];
        }
        user = JSON.parse(JSON.stringify(user));
        const userId = user.id;
        if (!userId) return Response.json({ message: "User ID not found after SSO login" }, { status: 500 });

        // 🔐 token untuk next-auth (tetap seperti sebelumnya)
        const jwtToken = jwt.sign(
            { id: userId, email: user.email, name: user.name, role: user.role },
            process.env.NEXTAUTH_SECRET,
            { expiresIn: "3d" }
        );

        const externalRole = extUser?.role || null;

        // === Buat attempt (status=active) bila ada context dari query
        let attemptId = null;
        if (eventTag || elearnId || elearnType) {
            const [attemptRes] = await db.query(
                `INSERT INTO elearning_attempts (user_id, event_tag, elearning_id, elearning_type, status, created_at)
         VALUES (?, ?, ?, ?, 'active', NOW())`,
                [userId, eventTag, elearnId, elearnType]
            );
            attemptId = attemptRes.insertId;

            // Jika login sudah membawa "score", simpan sebagai event progress pertama (ledger)
            if (score != null) {
                try {
                    await db.query(
                        `INSERT INTO elearning_events
              (attempt_id, user_id, event_tag, elearning_id, elearning_type, score, event_kind, external_role, source, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 'progress', ?, 'sso', NOW())`,
                        [attemptId, userId, eventTag, elearnId, elearnType, score, externalRole ?? null]
                    );
                } catch (e) {
                    console.warn("Failed to insert initial progress event:", e?.message || e);
                }
            }
        }

        // === Set cookie httpOnly untuk attempt (jika dibuat)
        const headers = new Headers({ "Cache-Control": "no-store" });
        if (attemptId) {
            const attemptToken = jwt.sign(
                { aid: attemptId, uid: userId },
                process.env.NEXTAUTH_SECRET,
                { expiresIn: '8h', issuer: 'your-app', audience: 'your-web' }
            );
            // Note: jika lintas-domain, ubah SameSite=None; Secure
            headers.append(
                'Set-Cookie',
                `attempt=${attemptToken}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${60 * 60 * 8}`
            );
        }

        // === Redirect tanpa event params (context sudah di DB + cookie)
        if (wantRedirect || hasCallback) {
            const qp = new URLSearchParams();
            qp.set("token", jwtToken);
            if (callbackUrl) qp.set("callbackUrl", callbackUrl);

            return new Response(null, {
                status: 302,
                headers: { ...Object.fromEntries(headers), Location: `${origin}/sso?${qp.toString()}` },
            });
        }

        // mode JSON (ikutkan header cookie bila ada)
        return new Response(JSON.stringify({
            success: true,
            data: {
                id: userId,
                email: user.email,
                name: user.name,
                role: user.role,
                nik: user.nik,
                gender: user.gender,
                token: jwtToken
            },
        }), { status: 200, headers });

    } catch (err) {
        console.error("SSO login error:", err);
        return Response.json({ message: "Internal Server Error during SSO" }, { status: 500 });
    }
}
