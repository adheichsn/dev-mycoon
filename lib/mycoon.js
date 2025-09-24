// lib/mycoon.js

/**
 * Auto-register user ke sistem myCoon
 * @param {Object} param0
 * @param {number} param0.id - user id lokal
 * @param {string} param0.nik
 * @param {string} param0.email
 * @param {string} param0.name
 * @param {string} param0.gender
 */
export async function autoRegisterMyCoon({ id, nik, email, name, gender }) {
    const apiUrl = process.env.MDL_BASE_URL;
    const apiKey = process.env.MYCOON_API_KEY;

    if (!apiUrl || !apiKey) {
        throw new Error("MYCOON_API_URL atau MYCOON_API_KEY belum diset di .env");
    }

    const body = {
        id,
        nik: nik || "",
        email: email || "",
        name: name || "",
        gender: gender?.toUpperCase() === "FEMALE" ? "FEMALE" : "MALE",
    };

    try {
        const res = await fetch(apiUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-key": apiKey,
            },
            body: JSON.stringify(body),
        });

        const json = await res.json().catch(() => ({}));

        if (!res.ok) {
            throw new Error(`myCoon API failed (${res.status}): ${JSON.stringify(json)}`);
        }

        console.log("[myCoon] auto-register success:", json);
        return json; // { user_id: 0 }
    } catch (err) {
        console.error("[myCoon] auto-register error:", err);
        throw err;
    }
}
