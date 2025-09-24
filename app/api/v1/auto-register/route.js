import { NextResponse } from "next/server";
import { db } from "@/lib/db";

const trimOrNull = (v) => (v == null ? null : String(v).trim() || null);
const toGender = (v) => {
    const g = String(v || "").toUpperCase();
    if (["FEMALE", "WANITA"].includes(g)) return "FEMALE";
    return "MALE";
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
        return;
    } catch (e) {
        if (e?.code !== "ER_DUP_ENTRY") throw e;

        // fallback: coba update tanpa email/nik (yang berpotensi bentrok)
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
        // 0) Auth sederhana via API key
        const apiKey = req.headers.get("x-api-key");
        if (!apiKey || apiKey !== process.env.MYCOON_API_KEY) {
            return NextResponse.json({ message: "invalid or missing api key" }, { status: 401 });
        }

        // 1) Ambil & normalisasi input
        const body = await req.json();
        const id = Number(body?.id);
        const nik = trimOrNull(body?.nik);
        const email = trimOrNull(body?.email);
        const name = trimOrNull(body?.name);
        const gender = toGender(body?.gender);

        if (!id || !name) {
            return NextResponse.json({ message: "id dan name wajib" }, { status: 400 });
        }

        // 2) Cari by ID terlebih dahulu
        {
            const [byId] = await db.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [id]);
            if (byId.length) {
                await safeUpdateUserById(id, { nik, email, name, gender });
                return NextResponse.json({ user_id: id });
            }
        }

        // 3) Kalau belum ada by ID → cari by email/nik (idempotent dengan unique keys)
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

        // 4) Tidak ada by ID dan tidak ada by email/nik → INSERT baru dengan id yang diberi
        try {
            await db.query(
                `INSERT INTO users (id, name, email, password, role, is_sso, gender, nik)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [id, name, email || "", "", "user", 1, gender, nik]
            );
            return NextResponse.json({ user_id: id });
        } catch (e) {
            // Bisa saja ada race: orang lain keburu membuat user yang sama (email/nik) di momen ini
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
            // Kalau duplikatnya bukan karena email/nik, atau tetap gagal → lempar error server
            console.error("auto-register insert error:", e);
            return NextResponse.json({ message: "internal error" }, { status: 500 });
        }
    } catch (err) {
        console.error("auto-register error:", err);
        return NextResponse.json({ message: "internal error" }, { status: 500 });
    }
}
