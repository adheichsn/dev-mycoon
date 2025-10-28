// /lib/mdl.js

// Ambil base URL & token dari env. Kita kasih fallback ke dua nama env yang kamu pakai.
const API_BASE =
    process.env.SSO_API_BASE_URL ||
    process.env.MDL_BASE_URL ||
    "";

const API_TOKEN =
    process.env.EXTERNAL_API_TOKEN ||
    process.env.MDL_API_TOKEN ||
    "";

const X_API_KEY = process.env.X_API_KEY || process.env["x-api-key"] || null;

function okToCall() {
    return !!API_BASE && !!API_TOKEN;
}

// Buang hanya undefined / null.
// Jangan buang "" karena MDL mungkin butuh field kosong sebagai dimensi, contoh elearning_type === "".
function stripUndefined(obj) {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
        if (v !== undefined && v !== null) {
            out[k] = v;
        }
    }
    return out;
}

/**
 * Kirim skor final user ke MDL.
 *
 * Body (sesuai spek MDL terbaru):
 * {
 *   "event_tag": "...",
 *   "elearning_id": "...",          // jangan paksa number, kirim apa adanya
 *   "elearning_type": "...",        // boleh ""
 *   "mydigilearn_user_id": "...",   // id user di MDL
 *   "user_id": 123,                 // id user di myCoon
 *   "score": 100
 * }
 */
export async function pushMyCoonScore({
    event_tag,
    elearning_id,
    elearning_type = "",
    user_id,        // numeric, id user myCoon
    mdl_user_id,    // string, mydigilearn_user_id dari MDL
    score,
}) {
    if (!okToCall()) {
        return { ok: false, skipped: true, reason: "MDL config incomplete" };
    }

    const url = `${API_BASE}/external/mycoon/score`;

    const body = stripUndefined({
        event_tag: String(event_tag ?? ""),
        elearning_id:
            elearning_id !== undefined && elearning_id !== null
                ? String(elearning_id)
                : "",
        elearning_type: String(elearning_type ?? ""),
        mydigilearn_user_id: mdl_user_id
            ? String(mdl_user_id)
            : undefined,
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

        // Kita anggap sukses kalau:
        // - HTTP status OK
        // - dan MDL balas { success: true } ATAU status_code: 200
        const bizOk =
            res.ok &&
            (json?.success === true ||
                Number(json?.status_code) === 200);

        return {
            ok: bizOk,
            status: res.status,
            json,
            payload: body,
        };
    } catch (e) {
        return {
            ok: false,
            error: e?.message || "network_error",
            payload: body,
        };
    } finally {
        clearTimeout(killer);
    }
}
