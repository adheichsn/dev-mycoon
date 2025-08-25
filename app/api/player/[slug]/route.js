import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { writeSimulationScoresToEvents } from "@/app/utils/syncPlayersToEvents";

// ============ TOKEN VERIFY (tanpa iss/aud, fallback NEXTAUTH) ============
const SECRET_ELEARN = process.env.JWT_SECRET
    ? new TextEncoder().encode(process.env.JWT_SECRET)
    : null;
const SECRET_NEXTAUTH = process.env.NEXTAUTH_SECRET
    ? new TextEncoder().encode(process.env.NEXTAUTH_SECRET)
    : null;

async function verifyWith(secret, token, opts = {}) {
    if (!secret || !token) return null;
    try { const { payload } = await jwtVerify(token, secret, opts); return payload; }
    catch { return null; }
}
async function verifyTokenSmart(token) {
    let p = await verifyWith(SECRET_ELEARN, token);
    if (p) return p;
    if (SECRET_NEXTAUTH) {
        p = await verifyWith(SECRET_NEXTAUTH, token);
        if (p) return p;
    }
    return null;
}

// ================== HELPERS ==================
function getCookieMap(req) {
    const header = req.headers.get("cookie") || "";
    const map = {};
    header.split(";").forEach((s) => {
        const i = s.indexOf("=");
        if (i > -1) {
            const k = decodeURIComponent(s.slice(0, i).trim());
            const v = decodeURIComponent(s.slice(i + 1).trim());
            map[k] = v;
        }
    });
    return map;
}
function getIncomingToken(req, searchParams, body) {
    const fromBody = body?.token;
    const fromQuery = searchParams.get("token");
    const auth = req.headers.get("authorization");
    const fromHeader = auth && auth.startsWith("Bearer ") ? auth.slice(7) : null;
    const cookies = getCookieMap(req);
    const fromCookie =
        cookies.elearn_token ||
        cookies.__Secure_elearn_token ||
        cookies["__Secure-elearn_token"] ||
        cookies["__Secure-next-auth.session-token"] ||
        cookies["next-auth.session-token"] || null;
    return fromBody || fromQuery || fromHeader || fromCookie || null;
}
function toIntOrNull(v) {
    if (v == null) return null;
    if (typeof v === "number" && Number.isInteger(v)) return v;
    if (typeof v === "string" && /^\d+$/.test(v)) return parseInt(v, 10);
    return null;
}
async function resolveUserId({ req, slug, body }) {
    const url = new URL(req.url);
    const token = getIncomingToken(req, url.searchParams, body);

    // slug angka → langsung
    if (/^\d+$/.test(slug)) return String(slug);

    // token dari body/query/header/cookie
    if (token) {
        const p = await verifyTokenSmart(token);
        if (p) {
            let uid = p.id ?? p.sub ?? null;
            const email = p.email ?? (typeof p.sub === "string" && p.sub.includes("@") ? p.sub : null);
            uid = toIntOrNull(uid);
            if (!uid && email) {
                const [u] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
                if (u?.length) uid = u[0].id;
            }
            if (uid) return String(uid);
        }
    }

    // fallback: slug adalah token
    const p2 = await verifyTokenSmart(slug);
    if (p2) {
        let uid = p2.id ?? p2.sub ?? null;
        const email = p2.email ?? (typeof p2.sub === "string" && p2.sub.includes("@") ? p2.sub : null);
        uid = toIntOrNull(uid);
        if (!uid && email) {
            const [u] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
            if (u?.length) uid = u[0].id;
        }
        if (uid) return String(uid);
    }

    return null;
}

// Ambil konteks e-learning dari body → query → cookie → DB(last)
async function resolveElearnContext({ req, searchParams, body, userId }) {
    let eventTag =
        body?.eventTag ?? searchParams.get("event-tag") ?? null;
    let elearningId =
        body?.elearningId ?? body?.elearnId ?? searchParams.get("elearning-id") ?? null;
    let elearningType =
        body?.elearningType ?? body?.elearnType ?? searchParams.get("elearning-type") ?? null;

    if (!eventTag || !elearningId || !elearningType) {
        const c = getCookieMap(req);
        if (!eventTag) eventTag = c.elearn_tag || null;
        if (!elearningId) elearningId = c.elearn_id || null;
        if (!elearningType) elearningType = c.elearn_type || null;
    }

    if (!eventTag) {
        let sql = `
        SELECT event_tag, elearning_id, elearning_type
        FROM elearning_events
        WHERE user_id = ?
        AND (event_tag IS NOT NULL AND event_tag NOT LIKE '%:%')
        ORDER BY id DESC
        LIMIT 1
        `;
        let params = [userId];
        if (elearningId) {
            sql = `
        SELECT event_tag, elearning_id, elearning_type
        FROM elearning_events
        WHERE user_id = ?
        AND elearning_id = ?
        AND (event_tag IS NOT NULL AND event_tag NOT LIKE '%:%')
        ORDER BY id DESC
        LIMIT 1
        `;
            params = [userId, elearningId];
        }
        const [r] = await db.query(sql, params);
        if (r?.length) {
            eventTag = eventTag ?? r[0].event_tag;
            elearningId = elearningId ?? r[0].elearning_id;
            elearningType = elearningType ?? r[0].elearning_type;
        }
    }

    return { eventTag, elearningId, elearningType };
}

// ================== HANDLERS ==================

// GET user + players (+journals) — (sama seperti versi kamu)
export async function GET(req, { params }) {
    const userId = await resolveUserId({ req, slug: params.slug, body: null });
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let connection;
    try {
        connection = await db.getConnection();
        const [userRows] = await connection.execute(
            `SELECT u.id AS user_id, u.name AS user_name, u.gender,
            d.name AS division_name, w.name AS witel_name
            FROM users u
            LEFT JOIN divisions d ON u.division_id = d.id
            LEFT JOIN witels    w ON u.witel_id    = w.id
            WHERE u.id = ?`,
            [userId]
        );
        if (!userRows.length) return NextResponse.json({ error: "User not found" }, { status: 404 });

        const [players] = await connection.execute(`SELECT * FROM players WHERE user_id = ?`, [userId]);

        const playerIds = players.map(p => p.id);
        let journals = [];
        if (playerIds.length) {
            const placeholders = playerIds.map(() => "?").join(",");
            const [jr] = await connection.query(
                `SELECT * FROM player_journals WHERE player_id IN (${placeholders})`,
                playerIds
            );
            journals = jr.reduce((acc, j) => {
                (acc[j.player_id] ||= []).push({
                    gameStage: j.game_stage, content: j.content, createdAt: j.created_at,
                });
                return acc;
            }, {});
        }

        return NextResponse.json({
            user: {
                id: userRows[0].user_id,
                name: userRows[0].user_name,
                gender: userRows[0].gender || "none",
                division: userRows[0].division_name,
                witel: userRows[0].witel_name,
            },
            players: players.map(p => ({ ...p, journalDatas: journals[p.id] || [] })),
        });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// POST buat player — (tetap sama)
export async function POST(req, { params }) {
    const data = await req.json().catch(() => ({}));
    const userId = await resolveUserId({ req, slug: params.slug, body: data });
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { game_stage_progress, target_company_selected } = data;
    if (game_stage_progress && typeof game_stage_progress !== "string")
        return NextResponse.json({ error: "Invalid game_stage_progress" }, { status: 400 });
    if (target_company_selected && typeof target_company_selected !== "string")
        return NextResponse.json({ error: "Invalid target_company_selected" }, { status: 400 });

    let connection;
    try {
        connection = await db.getConnection();
        const [result] = await connection.execute(
            `INSERT INTO players (user_id, game_stage_progress, target_company_selected) VALUES (?, ?, ?)`,
            [userId, game_stage_progress || null, target_company_selected || null]
        );
        return NextResponse.json({ message: "Player created", playerId: result.insertId });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// PUT: update skor/progress + sinkron ledger (konteks otomatis)
export async function PUT(req, { params }) {
    const url = new URL(req.url);
    const searchParams = url.searchParams;
    const data = await req.json().catch(() => ({}));

    const userId = await resolveUserId({ req, slug: params.slug, body: data });
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { playerId, gameStageProgress, journalEntry, scoreUpdate, final } = data;

    // —— ambil konteks otomatis
    const ctx = await resolveElearnContext({ req, searchParams, body: data, userId });
    let { eventTag, elearningId, elearningType } = ctx;
    let tags = Array.isArray(data?.tags) ? data.tags : (eventTag ? [String(eventTag)] : []);

    if (!playerId) return NextResponse.json({ error: "playerId is required" }, { status: 400 });

    // validasi journal
    if (journalEntry) {
        if (typeof journalEntry !== "object" ||
            typeof journalEntry.gameStage !== "string" ||
            typeof journalEntry.content !== "string") {
            return NextResponse.json({ error: "Invalid journalEntry format" }, { status: 400 });
        }
    }

    // whitelist field skor
    const validScoreFields = [
        "prospecting_and_profiling_score",
        "rapport_score",
        "probing_score",
        "solution_score",
        "objection_and_closing_score",
    ];
    const sanitizedScores = [];
    if (scoreUpdate && typeof scoreUpdate === "object") {
        for (const [field, value] of Object.entries(scoreUpdate)) {
            if (validScoreFields.includes(field) && typeof value === "number") {
                sanitizedScores.push({ field, value });
            } else {
                return NextResponse.json({ error: `Invalid score field: ${field}` }, { status: 400 });
            }
        }
    }

    let connection;
    try {
        connection = await db.getConnection();

        if (gameStageProgress && typeof gameStageProgress === "string") {
            await connection.execute(
                `UPDATE players SET game_stage_progress = ? WHERE id = ? AND user_id = ?`,
                [gameStageProgress, playerId, userId]
            );
        }

        if (journalEntry) {
            await connection.execute(
                `INSERT INTO player_journals (player_id, game_stage, content) VALUES (?, ?, ?)`,
                [playerId, journalEntry.gameStage, journalEntry.content]
            );
        }

        for (const { field, value } of sanitizedScores) {
            await connection.execute(
                `UPDATE players SET ${field} = ? WHERE id = ? AND user_id = ?`,
                [value, playerId, userId]
            );
        }

        // ambil nilai terbaru & hitung total
        const [rows] = await connection.execute(
            `SELECT
            prospecting_and_profiling_score, rapport_score, probing_score,
            solution_score, objection_and_closing_score, total_score, created_at
            FROM players WHERE id = ? AND user_id = ? LIMIT 1`,
            [playerId, userId]
        );
        if (!rows.length) return NextResponse.json({ error: "Player not found after update" }, { status: 404 });
        const p = rows[0];

        const computedTotal =
            Number(p.prospecting_and_profiling_score || 0) +
            Number(p.rapport_score || 0) +
            Number(p.probing_score || 0) +
            Number(p.solution_score || 0) +
            Number(p.objection_and_closing_score || 0);

        const t = Number(p.total_score);
        const total = Number.isFinite(t) && t > 0 ? t : computedTotal;

        // persist total_score agar konsisten
        await connection.execute(
            `UPDATE players SET total_score = ? WHERE id = ? AND user_id = ?`,
            [total, playerId, userId]
        );

        const stagesMapped = {
            prospecting: Number(p.prospecting_and_profiling_score || 0),
            rapport: Number(p.rapport_score || 0),
            probing: Number(p.probing_score || 0),
            solution: Number(p.solution_score || 0),
            closing: Number(p.objection_and_closing_score || 0),
        };

        // final-only? kirim final=true dari Unity kalau selesai
        if (final === true || data?.eventKind === "final") {
            await writeSimulationScoresToEvents({
                userId: Number(userId),
                eventTag,
                tags,
                elearningId,
                elearningType,
                total,
                stages: stagesMapped,
                source: "players-final",
            });
            return NextResponse.json({ message: "Player updated", synced: true, final: true, ctx, tags });
        }

        // progress → tulis per-stage saja (Last Seen ikut gerak)
        await writeSimulationScoresToEvents({
            userId: Number(userId),
            eventTag,
            tags,
            elearningId,
            elearningType,
            stages: stagesMapped,
            source: "players-progress",
        });

        return NextResponse.json({ message: "Progress saved", synced: true, final: false, ctx, tags });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}
