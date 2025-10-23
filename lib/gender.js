export function normalizeGender(v) {
    const s = String(v ?? "").trim().toUpperCase();

    // variasi "pria"
    if (["MALE", "M", "L", "PRIA", "LAKI-LAKI", "LAKI LAKI", "COWO", "COWOK"].includes(s)) {
        return "PRIA";
    }
    // variasi "wanita"
    if (["FEMALE", "F", "P", "WANITA", "PEREMPUAN", "CEWE", "CEWEK"].includes(s)) {
        return "WANITA";
    }
    // fallback aman
    return "NONE";
}

export function toMyCoonGender(v) {
    return normalizeGender(v) === "WANITA" ? "FEMALE" : "MALE";
}
