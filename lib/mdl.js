const API_BASE = process.env.SSO_API_BASE_URL;
const API_TOKEN = process.env.EXTERNAL_API_TOKEN;
const X_API_KEY = process.env.X_API_KEY || process.env["x-api-key"] || null;

function okToCall() { return !!API_BASE && !!API_TOKEN; }

const compact = (o) =>
    Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));

/**
 * Kirim skor ke MDL (myCoon → MDL)
 * Body:
 * {
 *   event_tag: string,
 *   elearning_id: number,
 *   elearning_type: string,
 *   mydigilearn_user_id: string,   // underscore (benar)
 *   user_id: number,               // ID user myCoon
 *   score: number
 * }
 */
export async function pushMyCoonScore({
    event_tag,
    elearning_id,
    elearning_type = "",
    user_id,       // myCoon user id
    mdl_user_id,   // MDL user id (string)
    score,
}) {
    if (!okToCall()) {
        return { ok: false, skipped: true, reason: "MDL config incomplete" };
    }

    const url = `${API_BASE}/external/mycoon/score`;

    const body = compact({
        event_tag: String(event_tag ?? ""),
        elearning_id: Number(elearning_id) || 0,
        elearning_type: String(elearning_type ?? ""),
        mydigilearn_user_id: mdl_user_id ? String(mdl_user_id) : undefined,
        user_id: Number(user_id) || 0,
        score: Math.round(Number(score) || 0),
    });

    const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_TOKEN}`,
        ...(X_API_KEY ? { "x-api-key": X_API_KEY } : {}),
    };

    const controller = new AbortController();
    const killer = setTimeout(() => controller.abort(), 15000);

    try {
        const res = await fetch(url, {
            method: "POST",
            headers,
            body: JSON.stringify(body),
            cache: "no-store",
            signal: controller.signal,
        });
        const json = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, json, payload: body };
    } catch (e) {
        return { ok: false, error: e?.message || "network_error" };
    } finally {
        clearTimeout(killer);
    }
}
