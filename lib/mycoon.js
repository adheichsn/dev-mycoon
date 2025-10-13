// /lib/mycoon.js

/**
 * Kirim score ke sistem MyCoon
 */
export async function pushScore(score, ctxOverride = {}) {
    const res = await fetch("/api/scores/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ score: Number(score), ...ctxOverride }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) {
        throw new Error(json?.message || `Submit failed (${res.status})`);
    }
    return json;
}

/**
 * Auto register user ke sistem MyCoon via API internal
 */
export async function autoRegisterMyCoon({ id, nik, email, name, gender }) {
    if (!id || !name) {
        console.warn("[MyCoon] Skip auto-register: missing id or name", { id, name });
        return { skipped: true };
    }

    try {
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";

        // Tambahkan log ini ⬇️
        console.log("[MyCoon] Sending auto-register payload:", {
            id,
            nik,
            email,
            name,
            gender,
            baseUrl,
            apiKey: process.env.MYCOON_API_KEY ? "(present)" : "(missing)",
        });

        const res = await fetch(`${baseUrl}/api/auth/v1/auto-register`, {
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