import { db } from "@/lib/db";

function isNum(v) {
    return typeof v === "number" && Number.isFinite(v);
}
function sanitizeTag(tag) {
    return String(tag ?? "").trim().slice(0, 255);
}

/**
 * @param {Object} params
 * @param {number} params.userId
 * @param {string} [params.eventTag="simulation"]
 * @param {string[]} [params.tags=null]
 * @param {string|null} [params.elearningId=null]
 * @param {string|null} [params.elearningType=null]
 * @param {number} [params.total]
 * @param {Object} [params.stages={}]
 * @param {string} [params.source="simulation"]
 * @param {Date|string|null} [params.createdAt=null]
 */
export async function writeSimulationScoresToEvents({
    userId,
    eventTag = "simulation",
    tags = null,
    elearningId = null,
    elearningType = null,
    total,
    stages = {},
    source = "simulation",
    createdAt = null,
}) {
    const tagList = Array.isArray(tags) && tags.length
        ? tags.map(sanitizeTag).filter(Boolean)
        : [sanitizeTag(eventTag)];

    const rows = [];

    for (const tag of tagList) {
        // total score per tag
        if (isNum(total)) {
            rows.push([userId, tag, total, elearningId, elearningType, null, source, createdAt]);
        }
        // per-stage score → event_tag jadi "tag:stage"
        for (const [key, val] of Object.entries(stages || {})) {
            if (isNum(val)) {
                rows.push([userId, `${tag}:${key}`, val, elearningId, elearningType, null, source, createdAt]);
            }
        }
    }

    if (!rows.length) return;

    const valuesSql = rows
        .map(
            r => r[7] ? "(?, ?, ?, ?, ?, ?, ?, ?)"
                : "(?, ?, ?, ?, ?, ?, ?, NOW())"
        )
        .join(",");

    // Flatten sambil ganti null createdAt jadi tidak dipakai (biar placeholder pas)
    const params = rows.flatMap(r => (r[7] ? r : r.slice(0, 7)));

    await db.query(
        `
        INSERT INTO elearning_events
            (user_id, event_tag, score, elearning_id, elearning_type, external_role, source, created_at)
        VALUES
        ${valuesSql}
    `,
        params
    );
}

export async function writeScoresByTag({
    userId,
    entries = [],
    defaultElearningId = null,
    defaultElearningType = null,
    defaultSource = "simulation",
    defaultCreatedAt = null,
}) {
    const rows = [];

    for (const ent of entries) {
        const tag = sanitizeTag(ent?.eventTag);
        if (!tag) continue;

        const elearnId = ent?.elearningId ?? defaultElearningId;
        const elearnType = ent?.elearningType ?? defaultElearningType;
        const source = ent?.source ?? defaultSource;
        const createdAt = ent?.createdAt ?? defaultCreatedAt;

        if (isNum(ent?.total)) {
            rows.push([userId, tag, ent.total, elearnId, elearnType, null, source, createdAt]);
        }
        for (const [key, val] of Object.entries(ent?.stages || {})) {
            if (isNum(val)) {
                rows.push([userId, `${tag}:${key}`, val, elearnId, elearnType, null, source, createdAt]);
            }
        }
    }

    if (!rows.length) return;

    const valuesSql = rows
        .map(
            r => r[7] ? "(?, ?, ?, ?, ?, ?, ?, ?)"
                : "(?, ?, ?, ?, ?, ?, ?, NOW())"
        )
        .join(",");

    const params = rows.flatMap(r => (r[7] ? r : r.slice(0, 7)));

    await db.query(
        `
        INSERT INTO elearning_events
        (user_id, event_tag, score, elearning_id, elearning_type, external_role, source, created_at)
        VALUES
        ${valuesSql}
    `,
        params
    );
}
