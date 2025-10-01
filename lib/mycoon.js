// /lib/mycoon.js

/**
 * Kirim score ke sistem MyCoon
 */
export async function pushScore(score, override = {}) {
    const ls = (k) => {
        try {
            return localStorage.getItem(k);
        } catch {
            return null;
        }
    };

    const accessToken = override.accessToken ?? ls("access_token");
    const event_tag = override.event_tag ?? ls("event-tag");
    const elearning_id = override.elearning_id ?? ls("elearning-id");
    const elearning_type = override.elearning_type ?? ls("elearning-type");
    const user_id = override.user_id ?? ls("user_id");

    const res = await fetch("/api/scores/push", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
            event_tag,
            elearning_id: Number(elearning_id),
            elearning_type,
            user_id: Number(user_id),
            score: Number(score),
        }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) {
        throw new Error(`Push failed: ${json?.message ?? res.status}`);
    }
    return json;
}

/**
 * Auto register user ke sistem MyCoon via API internal
 */
export async function autoRegisterMyCoon({ id, nik, email, name, gender }) {
    try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ""}/api/auth/v1/auto-register`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-key": process.env.MYCOON_API_KEY || "",
            },
            body: JSON.stringify({ id, nik, email, name, gender }),
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.user_id == null) {
            throw new Error(`AutoRegister failed: ${json?.message ?? res.status}`);
        }
        return json;
    } catch (err) {
        console.error("[MyCoon] autoRegister error", err);
        throw err;
    }
}
