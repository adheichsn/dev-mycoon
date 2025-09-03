const BASE = (process.env.GBL_BASE_URL || "").replace(/\/+$/, "");
const KEY = (process.env.GBL_API_KEY || process.env.GBL_RESOLVE_API_KEY || "").trim();

function authHeaders() {
    if (!KEY) throw new Error("Missing GBL_API_KEY / GBL_RESOLVE_API_KEY");
    if (KEY.toLowerCase().startsWith("bearer ")) return { Authorization: KEY };
    return { "X-API-Key": KEY };
}

export async function getGBLUserByEmail(email) {
    if (!BASE) throw new Error("Missing GBL_BASE_URL");
    const url = `${BASE}/users?email=${encodeURIComponent(email)}`;
    const res = await fetch(url, { headers: { ...authHeaders() }, cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GBL get failed: ${res.status} ${await res.text().catch(() => "")}`);
    const data = await res.json().catch(() => null);
    return data?.user ?? data ?? null;
}

export async function createGBLUser({ email, name, role, gender, nik, meta }) {
    if (!BASE) throw new Error("Missing GBL_BASE_URL");
    const res = await fetch(`${BASE}/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ email, name, role, gender, nik, meta }),
    });
    if (!res.ok && res.status !== 409) throw new Error(`GBL create failed: ${res.status} ${await res.text().catch(() => "")}`);
    try { return await res.json(); } catch { return { ok: true }; }
}

export async function ensureGBLUser(payload) {
    const exist = await getGBLUserByEmail(payload.email).catch(() => null);
    if (exist) return exist;
    return await createGBLUser(payload);
}
