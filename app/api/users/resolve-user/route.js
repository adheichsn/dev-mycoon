import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// --- Auth x-api-key ---
function isAuthorized(req) {
    const key = req.headers.get("x-api-key");
    return !!key && key === process.env.GBL_RESOLVE_API_KEY;
}

/* ===================== GET ===================== */
export async function GET(req) {
    if (!isAuthorized(req)) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);

    // --- Mode resolve cepat (sesuai permintaan MDL) ---
    const email = (searchParams.get("email") || "").trim();
    const nik = (searchParams.get("nik") || "").trim();

    if (email || nik) {
        if (email && nik) {
            return NextResponse.json(
                { error: "Gunakan salah satu parameter: email ATAU nik" },
                { status: 400 }
            );
        }

        try {
            const sql = email
                ? "SELECT id FROM users WHERE email = ? LIMIT 1"
                : "SELECT id FROM users WHERE nik = ? LIMIT 1";
            const value = email || nik;

            const [[row]] = await db.query(sql, [value]);

            if (!row) return NextResponse.json({ found: false }, { status: 404 });

            return NextResponse.json({ found: true, user_id: row.id });
        } catch (e) {
            console.error("GET resolve (email/nik) error:", e);
            return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
        }
    }

    // --- Mode list + search (fallback seperti existing) ---
    const page = Math.max(parseInt(searchParams.get("page") || "1", 10), 1);
    const pageSize = Math.min(Math.max(parseInt(searchParams.get("pageSize") || "50", 10), 1), 200);
    const q = (searchParams.get("q") || "").trim();
    const offset = (page - 1) * pageSize;
    const like = `%${q}%`;

    try {
        const [rows] = await db.query(
            `
            SELECT 
            u.id, u.name, u.email, u.role, u.username,
            u.gender, u.location, u.job_position, u.nik,
            u.trex, u.is_sso, u.profile_picture, u.created_at,
            d.name AS division, w.name AS witel
            FROM users u
            LEFT JOIN divisions d ON u.division_id = d.id
            LEFT JOIN witels w ON u.witel_id = w.id
            WHERE (? = '' OR
            u.name LIKE ? OR u.email LIKE ? OR u.username LIKE ? OR u.nik LIKE ? OR
            d.name LIKE ? OR w.name LIKE ? OR u.job_position LIKE ?)
            ORDER BY u.id ASC
            LIMIT ? OFFSET ?
            `,
            [q, like, like, like, like, like, like, like, pageSize, offset]
        );

        const [[{ total }]] = await db.query(
            `
            SELECT COUNT(*) AS total
            FROM users u
            LEFT JOIN divisions d ON u.division_id = d.id
            LEFT JOIN witels w ON u.witel_id = w.id
            WHERE (? = '' OR
            u.name LIKE ? OR u.email LIKE ? OR u.username LIKE ? OR u.nik LIKE ? OR
            d.name LIKE ? OR w.name LIKE ? OR u.job_position LIKE ?)
            `,
            [q, like, like, like, like, like, like, like]
        );

        return NextResponse.json({
            data: rows,
            pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
        });
    } catch (e) {
        console.error("GET resolve-user list error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

/* ===================== POST: resolve by email/nik ===================== */
export async function POST(req) {
    if (!isAuthorized(req)) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body;
    try { body = await req.json(); }
    catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

    const email = (body.email || "").trim();
    const nik = (body.nik || "").trim();

    if (!email && !nik) {
        return NextResponse.json({ error: "email atau nik wajib diisi" }, { status: 400 });
    }

    try {
        const sql = email
            ? "SELECT id FROM users WHERE email = ? LIMIT 1"
            : "SELECT id FROM users WHERE nik = ? LIMIT 1";
        const value = email || nik;

        const [[row]] = await db.query(sql, [value]);

        if (!row) return NextResponse.json({ found: false }, { status: 404 });
        return NextResponse.json({ found: true, user_id: row.id });
    } catch (e) {
        console.error("POST resolve-user error:", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
