import { NextResponse } from "next/server";
import { db } from "@/lib/db";

const trimOrNull = (v) => (v == null ? null : (String(v).trim() || null));

const toGender = (v) => {
    const g = String(v || "").toUpperCase();
    if (["FEMALE", "WANITA"].includes(g)) return "WANITA";
    return "PRIA";
};

// Update aman: kalau kena ER_DUP_ENTRY (email/nik bentrok), kita coba ulang tanpa field unik itu
async function safeUpdateUserById(id, { nik, email, name, gender }) {
    try {
        await db.query(
            `UPDATE users SET
        nik = COALESCE(?, nik),
        email = COALESCE(?, email),
        name = COALESCE(?, name),
        gender = COALESCE(?, gender)
        WHERE id = ?`,
            [nik, email, name, gender, id]
        );
    } catch (e) {
        if (e?.code !== "ER_DUP_ENTRY") throw e;
        const fields = [];
        const params = [];
        if (name != null) { fields.push("name = ?"); params.push(name); }
        if (gender != null) { fields.push("gender = ?"); params.push(gender); }
        if (fields.length) {
            params.push(id);
            await db.query(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`, params);
        }
    }
}

export async function POST(req) {
    try {
        const API_KEY = process.env.MYCOON_API_KEY || "";
        const headerKey = req.headers.get("x-api-key") || "";

        if (!API_KEY || headerKey !== API_KEY) {
            return NextResponse.json({ message: "invalid or missing api key" }, { status: 401 });
        }

        const body = await req.json().catch(() => ({}));

        // parse id lebih ketat (hindari 0/NaN)
        const rawId = body?.id;
        const id = Number.isFinite(+rawId) && +rawId > 0 ? +rawId : null;

        const nik = trimOrNull(body?.nik);
        const email = trimOrNull(body?.email);
        const name = trimOrNull(body?.name); // boleh null kalau user sudah ada
        const gender = toGender(body?.gender);

        // Debug aman (aktifkan dengan SSO_DEBUG=1)
        if ((process.env.SSO_DEBUG || "") === "1") {
            console.log("[auto-register] in:", {
                hasKey: !!headerKey,
                id, name, email, nik, gender
            });
        }

        if (!id) {
            return NextResponse.json({ message: "id wajib & harus angka > 0" }, { status: 400 });
        }

        // 1) Cari by ID terlebih dahulu
        {
            const [byId] = await db.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [id]);
            if (byId.length) {
                // toleransi: kalau name null, tidak memblok; tetap update field lain
                await safeUpdateUserById(id, { nik, email, name, gender });
                return NextResponse.json({ user_id: id });
            }
        }

        // 2) Cari by email/nik
        {
            const [byKeys] = await db.query(
                `SELECT id FROM users
                WHERE (email = ? AND ? IS NOT NULL) OR (nik = ? AND ? IS NOT NULL)
                LIMIT 1`,
                [email, email, nik, nik]
            );
            if (byKeys.length) {
                const existingId = byKeys[0].id;
                await safeUpdateUserById(existingId, { nik, email, name, gender });
                return NextResponse.json({ user_id: existingId });
            }
        }

        // 3) Insert baru — untuk insert, name tetap wajib
        if (!name) {
            return NextResponse.json({ message: "name wajib untuk insert baru" }, { status: 400 });
        }

        try {
            await db.query(
                `INSERT INTO users (id, name, email, password, role, is_sso, gender, nik)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [id, name, email || "", "", "user", 1, gender, nik]
            );
            return NextResponse.json({ user_id: id });
        } catch (e) {
            // race / duplicate by email/nik
            if (e?.code === "ER_DUP_ENTRY") {
                const [byKeys2] = await db.query(
                    `SELECT id FROM users
                    WHERE (email = ? AND ? IS NOT NULL) OR (nik = ? AND ? IS NOT NULL)
                    LIMIT 1`,
                    [email, email, nik, nik]
                );
                if (byKeys2.length) {
                    const existingId = byKeys2[0].id;
                    await safeUpdateUserById(existingId, { nik, email, name, gender });
                    return NextResponse.json({ user_id: existingId });
                }
            }
            console.error("auto-register insert error:", e);
            return NextResponse.json({ message: "internal error" }, { status: 500 });
        }
    } catch (err) {
        console.error("auto-register error:", err);
        return NextResponse.json({ message: "internal error" }, { status: 500 });
    }
}
