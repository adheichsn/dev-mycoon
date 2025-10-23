export async function sendScoreToMDL({
    event_tag,
    elearning_id,
    elearning_type = "",
    mdl_user_id,
    score,
}) {
    const base =
        (process.env.MDL_BASE_URL || "").trim() ||
        (process.env.SSO_API_BASE_URL || "").trim();
    const token =
        (process.env.MDL_API_TOKEN || "").trim() ||
        (process.env.EXTERNAL_API_TOKEN || "").trim();

    if (!base || !token) {
        throw new Error("Konfigurasi MDL tidak lengkap (BASE/TOKEN kosong)");
    }

    const urls = [
        `${base.replace(/\/+$/, "")}/external/mycoon/score`,
        `${base.replace(/\/+$/, "")}/v1/external/mycoon/score`,
    ];

    const payload = {
        event_tag,
        elearning_id: String(elearning_id ?? ""),
        elearning_type: String(elearning_type ?? ""),
        user_id: String(mdl_user_id ?? ""),
        mdl_user_id: String(mdl_user_id ?? ""),
        score: Number(score) || 0,
    };

    const controller = new AbortController();
    const killer = setTimeout(() => controller.abort(), 20000);

    try {
        for (const url of urls) {
            const res = await fetch(url, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });

            const json = await res.json().catch(() => ({}));

            if (res.ok && (json?.success === true || json?.status_code === 200)) {
                return { ok: true, url, status: res.status, data: json };
            }
            if (res.status !== 404) {
                return { ok: false, url, status: res.status, data: json };
            }
        }
        return { ok: false, status: 404, data: { message: "all paths not found" } };
    } finally {
        clearTimeout(killer);
    }
}
