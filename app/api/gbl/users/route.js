import { db } from "@/lib/db";

function stripBearer(v) {
    v = (v || "").trim();
    return v.toLowerCase().startsWith("bearer ") ? v.slice(7).trim() : v;
}

function requireApiKey(req) {
    const auth = req.headers.get("authorization") || "";
    const xKey = req.headers.get("x-api-key") || "";
    const raw = (process.env.GBL_API_KEYS || process.env.GBL_API_KEY || process.env.GBL_RESOLVE_API_KEY || "").trim();

    if (!raw) {
        return { ok: false, res: new Response(JSON.stringify({ error: "Missing server API key config" }), { status: 500 }) };
    }

    const allowed = raw.split(",").map(s => stripBearer(s)).filter(Boolean);
    const providedCandidates = [stripBearer(auth), stripBearer(xKey)].filter(Boolean);

    const ok = providedCandidates.some(p => allowed.includes(p));
    if (!ok) {
        return { ok: false, res: new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }) };
    }
    return { ok: true };
}

function normRole(role) {
    if (!role) return "user";
    const r = String(role).toLowerCase();
    return r === "digistar" ? "user" : r;
}
function normGender(g) {
    const up = (g || "").toString().toUpperCase();
    if (up === "MALE" || up === "PRIA") return "PRIA";
    if (up === "FEMALE" || up === "WANITA") return "WANITA";
    return "none";
}

export async function GET(req) {
    const auth = requireApiKey(req);
    if (!auth.ok) return auth.res;

    const { searchParams } = new URL(req.url);
    const email = searchParams.get("email");
    if (!email) return new Response(JSON.stringify({ error: "email is required" }), { status: 400 });

    const [rows] = await db.query(
        "SELECT id, name, email, role, gender, nik, created_at FROM users WHERE email = ? LIMIT 1",
        [email]
    );
    if (rows.length === 0) return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
    return Response.json({ user: rows[0] });
}

export async function POST(req) {
    const auth = requireApiKey(req);
    if (!auth.ok) return auth.res;

    let body; try { body = await req.json(); } catch { body = null; }
    if (!body || !body.email || !body.name) {
        return new Response(JSON.stringify({ error: "email and name are required" }), { status: 400 });
    }

    const email = String(body.email).trim().toLowerCase();
    const name = String(body.name).trim();
    const role = normRole(body.role);
    const gender = normGender(body.gender);
    const nik = body.nik ?? null;

    const [rows] = await db.query("SELECT id, name, email, role, gender, nik FROM users WHERE email = ? LIMIT 1", [email]);
    if (rows.length > 0) {
        return new Response(JSON.stringify({ user: rows[0], message: "User already exists" }), { status: 409 });
    }

    await db.query(
        `INSERT INTO users (name, email, password, role, is_sso, gender, nik)
        VALUES (?, ?, '', ?, 1, ?, ?)`,
        [name || email, email, role, gender, nik]
    );
    const [rows2] = await db.query("SELECT id, name, email, role, gender, nik, created_at FROM users WHERE email = ? LIMIT 1", [email]);
    return new Response(JSON.stringify({ user: rows2[0] }), { status: 201 });
}
