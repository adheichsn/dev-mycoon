import { db } from "@/lib/db";

// Terima number atau string "88,5"/"88.5"
function isNumLoose(v) {
    if (typeof v === "number") return Number.isFinite(v);
    if (typeof v === "string" && v.trim() !== "") {
        const n = Number(v.trim().replace(",", "."));
        return Number.isFinite(n);
    }
    return false;
}
function toNumber(v) {
    return typeof v === "number" ? v : Number(String(v).trim().replace(",", "."));
}
function sanitizeTag(tag) {
    return String(tag ?? "").trim().slice(0, 255);
}
// Stage key aman: hilangkan spasi, ganti colon/spasi jadi dash, batasi panjang
function sanitizeStageKey(k) {
    return String(k ?? "")
        .trim()
        .replace(/[:\s]+/g, "-")
        .slice(0, 50);
}

/**
 * Append skor simulation ke elearning_events (ledger).
 * "Update" = menambah baris baru; dashboard akan ambil yang terbaru via view.
 *
 * @param {Object} params
 * @param {number} params.userId
 * @param {string} [params.eventTag="simulation"]
 * @param {string[]} [params.tags=null]                 // bila ingin tulis ke beberapa tag sekaligus
 * @param {string|number|null} [params.elearningId=null]
 * @param {string|null} [params.elearningType=null]
 * @param {number|string} [params.total]                // skor total
 * @param {Object} [params.stages={}]                   // { stageKey: score, ... }
 * @param {string|null} [params.externalRole=null]      // mis. 'digistar'
 * @param {string} [params.source="simulation"]         // asal event (bebas)
 * @param {Date|string|null} [params.createdAt=null]    // kalau null → NOW() di DB
 */
export async function writeSimulationScoresToEvents({
    userId,
    eventTag = "simulation",
    tags = null,
    elearningId = null,
    elearningType = null,
    total,
    stages = {},
    externalRole = null,
    source = "simulation",
    createdAt = null,
}) {
    const tagList = Array.isArray(tags) && tags.length
        ? tags.map(sanitizeTag).filter(Boolean)
        : [sanitizeTag(eventTag)];

    const rows = [];

    for (const tag of tagList) {
        // total score per tag
        if (isNumLoose(total)) {
            rows.push([userId, tag, toNumber(total), elearningId, elearningType, externalRole, source, createdAt]);
        }
        // per-stage score → event_tag = "tag:stage"
        for (const [rawKey, val] of Object.entries(stages || {})) {
            if (isNumLoose(val)) {
                const key = sanitizeStageKey(rawKey);
                if (!key) continue;
                rows.push([userId, `${tag}:${key}`, toNumber(val), elearningId, elearningType, externalRole, source, createdAt]);
            }
        }
    }

    if (!rows.length) return;

    const valuesSql = rows
        .map(r => r[7] ? "(?, ?, ?, ?, ?, ?, ?, ?)" : "(?, ?, ?, ?, ?, ?, ?, NOW())")
        .join(",");

    // Flatten params; untuk baris tanpa createdAt, kirim 7 kolom pertama (created_at diisi NOW())
    const params = rows.flatMap(r => (r[7] ? r : r.slice(0, 7)));

    try {
        await db.query(
            `
        INSERT INTO elearning_events
          (user_id, event_tag, score, elearning_id, elearning_type, external_role, source, created_at)
        VALUES
          ${valuesSql}
      `,
            params
        );
    } catch (e) {
        // logging biar gampang trace di prod
        console.error("writeSimulationScoresToEvents() failed", { count: rows.length, err: e?.message });
        throw e;
    }
}

/**
 * Versi batch byTag: entries = [{ eventTag, total, stages, elearningId, elearningType, externalRole, source, createdAt }, ...]
 */
export async function writeScoresByTag({
    userId,
    entries = [],
    defaultElearningId = null,
    defaultElearningType = null,
    defaultExternalRole = null,
    defaultSource = "simulation",
    defaultCreatedAt = null,
}) {
    const rows = [];

    for (const ent of entries) {
        const tag = sanitizeTag(ent?.eventTag);
        if (!tag) continue;

        const elearnId = ent?.elearningId ?? defaultElearningId;
        const elearnType = ent?.elearningType ?? defaultElearningType;
        const externalRole = ent?.externalRole ?? defaultExternalRole;
        const source = ent?.source ?? defaultSource;
        const createdAt = ent?.createdAt ?? defaultCreatedAt;

        if (isNumLoose(ent?.total)) {
            rows.push([userId, tag, toNumber(ent.total), elearnId, elearnType, externalRole, source, createdAt]);
        }
        for (const [rawKey, val] of Object.entries(ent?.stages || {})) {
            if (isNumLoose(val)) {
                const key = sanitizeStageKey(rawKey);
                if (!key) continue;
                rows.push([userId, `${tag}:${key}`, toNumber(val), elearnId, elearnType, externalRole, source, createdAt]);
            }
        }
    }

    if (!rows.length) return;

    const valuesSql = rows
        .map(r => r[7] ? "(?, ?, ?, ?, ?, ?, ?, ?)" : "(?, ?, ?, ?, ?, ?, ?, NOW())")
        .join(",");

    const params = rows.flatMap(r => (r[7] ? r : r.slice(0, 7)));

    try {
        await db.query(
            `
            INSERT INTO elearning_events
            (user_id, event_tag, score, elearning_id, elearning_type, external_role, source, created_at)
            VALUES
            ${valuesSql}
        `,
            params
        );
    } catch (e) {
        console.error("writeScoresByTag() failed", { count: rows.length, err: e?.message });
        throw e;
    }
}
