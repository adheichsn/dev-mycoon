import crypto from "crypto";
import jwt from "jsonwebtoken";
import { db } from "@/lib/db";

async function readBodySmart(req) {
    const ct = (req.headers.get("content-type") || "").toLowerCase();

    // 1) JSON
    if (ct.includes("application/json")) {
        return (await req.json().catch(() => ({}))) || {};
    }

    // 2) x-www-form-urlencoded
    if (ct.includes("application/x-www-form-urlencoded")) {
        const text = await req.text();
        const params = new URLSearchParams(text);
        return Object.fromEntries(params.entries());
    }

    // 3) fallback: coba JSON, kalau gagal kosong
    return (await req.json().catch(() => ({}))) || {};
}

export async function POST(req) {
    try {
        const { searchParams, origin } = new URL(req.url);
        const wantRedirect = searchParams.get("redirect") === "1";
        const hasCallback = searchParams.has("callbackUrl");
        const callbackUrl = hasCallback ? searchParams.get("callbackUrl") : null;
        const eventTag = searchParams.get("event-tag") || null;
        const elearnId = searchParams.get("elearning-id") || null;
        const elearnType = searchParams.get("elearning-type") || null;

        // --- BACA BODY robust (JSON / form) ---
        const body = await readBodySmart(req);

        // --- Ambil kredensial dari BODY, fallback ke QUERY (untuk seamless) ---
        // ⚠️ Passing password via query tidak disarankan untuk production. Pakai hanya jika terpaksa.
        const loginId =
            (body.username ?? body.email ?? body.nik ??
                searchParams.get("username") ?? searchParams.get("email") ?? searchParams.get("nik") ?? ""
            ).toString().trim();

        const password =
            (body.password ?? searchParams.get("password") ?? "").toString();

        if (!loginId) {
            return Response.json(
                { message: `"username" / "email" / "nik" is required` },
                { status: 400 }
            );
        }
        if (!password) {
            return Response.json(
                { message: `Password is required` },
                { status: 400 }
            );
        }

        // 🔐 Password encryption (JANGAN DIUBAH)
        const secretKey = process.env.SSO_SECRET_KEY;
        const iv = Buffer.alloc(16, 0);
        const cipher = crypto.createCipheriv("aes-256-cbc", secretKey, iv);
        let encrypted = cipher.update(password, "utf8", "hex");
        encrypted += cipher.final("hex");

        // 🌐 External SSO API config
        const apiBaseUrl = (process.env.SSO_API_BASE_URL || "").replace(/\/+$/, "");
        const rawToken = (process.env.EXTERNAL_API_TOKEN || "").trim();
        const authHeader = rawToken.toLowerCase().startsWith("bearer ")
            ? rawToken
            : `Bearer ${rawToken}`;

        // ✨ Tentukan payload dinamis (prioritas: field yang benar-benar dikirim)
        let payload = { password: encrypted };
        if (body.email || searchParams.get("email")) {
            payload.email = body.email ? String(body.email).trim() : searchParams.get("email");
        } else if (body.nik || searchParams.get("nik")) {
            payload.nik = body.nik ? String(body.nik).trim() : searchParams.get("nik");
        } else {
            payload.username = body.username
                ? String(body.username).trim()
                : (searchParams.get("username") || loginId);
        }

        // 🔥 Request ke SSO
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
        let data;
        try { data = JSON.parse(rawText); } catch { data = null; }

        if (!response.ok) {
            console.error("SSO error detail:", {
                status: response.status,
                responseText: (rawText || "").slice(0, 800),
            });
            return Response.json(
                { message: (data && (data.message || data.error || data.code)) || rawText || "SSO Login failed" },
                { status: response.status }
            );
        }

        // === Mapping user eksternal ===
        const extUser = (data && data.data) || {};
        const email = extUser.email;
        const name = extUser.name;
        const nik = extUser.nik || null;

        let gender = extUser.gender || "";
        gender = gender === "MALE" ? "PRIA" : gender === "FEMALE" ? "WANITA" : "none";

        // Sinkron ke users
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

        const userId = user?.id;
        if (!userId) {
            return Response.json({ message: "User ID not found after SSO login" }, { status: 500 });
        }

        // catat elearning_events jika param ada
        try {
            const externalRole = extUser?.role || null;
            if (eventTag || elearnId || elearnType || externalRole) {
                await db.query(
                    `INSERT INTO elearning_events
           (user_id, event_tag, elearning_id, elearning_type, external_role, source, created_at)
           VALUES (?, ?, ?, ?, ?, 'sso', NOW())`,
                    [userId, eventTag || null, elearnId || null, elearnType || null, externalRole]
                );
            }
        } catch (e) {
            console.warn("Failed to insert elearning_events via SSO:", e?.message || e);
        }

        // 🔐 Generate JWT
        const jwtToken = jwt.sign(
            { id: userId, email: user.email, name: user.name, role: user.role },
            process.env.NEXTAUTH_SECRET,
            { expiresIn: "3d" }
        );

        // 🔁 Redirect jika diminta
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

        // ✅ JSON mode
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
