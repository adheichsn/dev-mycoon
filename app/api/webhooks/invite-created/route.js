import crypto from "crypto";
import { db } from "@/lib/db";
import { ensureGBLUser } from "@/lib/gblClient";

function mapExternalRole(role) {
    if (!role) return "user";
    const r = String(role).toLowerCase();
    return r === "digistar" ? "user" : r;
}
function mapGender(g) {
    const up = (g || "").toString().toUpperCase();
    if (up === "MALE" || up === "PRIA") return "PRIA";
    if (up === "FEMALE" || up === "WANITA") return "WANITA";
    return "none";
}

function verify(bodyText, signature) {
    const secret = process.env.MDL_WEBHOOK_SECRET || "";
    if (!secret) return false;
    const expected = "sha256=" + crypto.createHmac("sha256", secret).update(bodyText).digest("hex");
    const got = String(signature || "");
    try {
        return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
    } catch {
        return false;
    }
}

export async function POST(req) {
    const raw = await req.text();
    const sig = req.headers.get("x-mdl-signature");
    if (!verify(raw, sig)) {
        return new Response(JSON.stringify({ error: "invalid signature" }), { status: 401 });
    }

    let payload;
    try { payload = JSON.parse(raw); }
    catch { return new Response(JSON.stringify({ error: "invalid json" }), { status: 400 }); }

    const inviteId = payload?.inviteId ?? payload?.invite_id ?? null;
    const email = payload?.email;
    const name = payload?.name || email;
    const role = mapExternalRole(payload?.role);
    const gender = mapGender(payload?.gender);
    const nik = payload?.nik ?? null;

    if (!inviteId || !email) {
        return new Response(JSON.stringify({ error: "missing inviteId/email" }), { status: 400 });
    }

    try {
        // catat event (anggap tabel SUDAH dibuat oleh init-db/migration)
        await db.query(
            `INSERT IGNORE INTO provisioning_events (invite_id, email, source, payload_json)
       VALUES (?, ?, 'MDL_INVITE', ?)`,
            [String(inviteId), String(email).toLowerCase(), JSON.stringify(payload)]
        );

        // upsert user lokal
        const [rows] = await db.query("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
        if (rows.length === 0) {
            await db.query(
                `INSERT INTO users (name, email, password, role, is_sso, gender, nik)
         VALUES (?, ?, '', ?, 1, ?, ?)`,
                [name || email, email, role, gender, nik]
            );
        } else {
            const user = rows[0];
            const updates = [];
            const params = [];
            if (name && user.name !== name) { updates.push("name=?"); params.push(name); }
            if (user.role !== role) { updates.push("role=?"); params.push(role); }
            if (user.gender !== gender) { updates.push("gender=?"); params.push(gender); }
            if (!user.nik && nik) { updates.push("nik=?"); params.push(nik); }
            if (updates.length) {
                params.push(user.id);
                await db.query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, params);
            }
        }

        // auto-register ke GBL (idempotent)
        await ensureGBLUser({
            email, name, role, gender, nik,
            meta: { origin: "MDL_INVITE", inviteId }
        });

        await db.query(
            `UPDATE provisioning_events SET status='SUCCESS', updated_at=NOW() WHERE invite_id=?`,
            [String(inviteId)]
        );

        return Response.json({ ok: true });
    } catch (e) {
        await db.query(
            `UPDATE provisioning_events SET status='FAILED', error_text=?, updated_at=NOW() WHERE invite_id=?`,
            [e?.message || String(e), String(inviteId)]
        );
        return new Response(JSON.stringify({ ok: false, error: e?.message || String(e) }), { status: 500 });
    }
}
