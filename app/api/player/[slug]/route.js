import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { writeSimulationScoresToEvents } from "@/lib/elearn-helpers"; // ⬅️ sesuaikan jika beda path

// ====== Token verification (tanpa iss/aud) + fallback NEXTAUTH ======
const SECRET_ELEARN = process.env.JWT_SECRET
    ? new TextEncoder().encode(process.env.JWT_SECRET)
    : null;
const SECRET_NEXTAUTH = process.env.NEXTAUTH_SECRET
    ? new TextEncoder().encode(process.env.NEXTAUTH_SECRET)
    : null;

async function verifyWith(secret, token, opts = {}) {
    if (!secret || !token) return null;
    try {
        const { payload } = await jwtVerify(token, secret, opts);
        return payload;
    } catch {
        return null;
    }
}

async function verifyTokenSmart(token) {
    let p = await verifyWith(SECRET_ELEARN, token); // polos, tanpa iss/aud
    if (p) return p;
    if (SECRET_NEXTAUTH) {
        p = await verifyWith(SECRET_NEXTAUTH, token);
        if (p) return p;
    }
    return null;
}

// ====== Helpers ======
function getIncomingToken(req, searchParams, body) {
    const fromBody = body?.token || null;
    const fromQuery = searchParams.get("token");
    const auth = req.headers.get("authorization");
    const fromHeader = auth && auth.startsWith("Bearer ") ? auth.slice(7) : null;

    // cookie fallback (elearn_token ditulis di /sso & /simulation)
    const cookieHeader = req.headers.get("cookie") || "";
    let fromCookie = null;
    if (cookieHeader) {
        const map = Object.fromEntries(
            cookieHeader.split(";").map((s) => {
                const i = s.indexOf("=");
                const k = decodeURIComponent(s.slice(0, i).trim());
                const v = decodeURIComponent(s.slice(i + 1).trim());
                return [k, v];
            })
        );
        fromCookie =
            map["elearn_token"] ||
            map["__Secure-elearn_token"] ||
            map["__Secure-next-auth.session-token"] ||
            map["next-auth.session-token"] ||
            null;
    }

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

    // 1) slug angka = langsung userId
    if (/^\d+$/.test(slug)) return String(slug);

    // 2) ada token di header/query/body/cookie
    if (token) {
        const p = await verifyTokenSmart(token);
        if (p) {
            let userId = p.id ?? p.sub ?? null;
            const email = p.email ?? (typeof p.sub === "string" && p.sub.includes("@") ? p.sub : null);
            userId = toIntOrNull(userId);
            if (!userId && email) {
                const [u] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
                if (u?.length) userId = u[0].id;
            }
            if (userId) return String(userId);
        }
    }

    // 3) fallback: anggap slug sendiri adalah token
    const p2 = await verifyTokenSmart(slug);
    if (p2) {
        let userId = p2.id ?? p2.sub ?? null;
        const email = p2.email ?? (typeof p2.sub === "string" && p2.sub.includes("@") ? p2.sub : null);
        userId = toIntOrNull(userId);
        if (!userId && email) {
            const [u] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
            if (u?.length) userId = u[0].id;
        }
        if (userId) return String(userId);
    }

    return null;
}

// ================== HANDLERS ==================

// GET: data user + players + journals
export async function GET(req, { params }) {
    const userId = await resolveUserId({ req, slug: params.slug, body: null });
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let connection;
    try {
        connection = await db.getConnection();

        const [userRows] = await connection.execute(
            `
      SELECT u.id AS user_id, u.name AS user_name, u.gender,
             d.name AS division_name, w.name AS witel_name
      FROM users u
      LEFT JOIN divisions d ON u.division_id = d.id
      LEFT JOIN witels    w ON u.witel_id    = w.id
      WHERE u.id = ?
    `,
            [userId]
        );

        if (!userRows.length) return NextResponse.json({ error: "User not found" }, { status: 404 });

        const userInfo = userRows[0];

        const [players] = await connection.execute(`SELECT * FROM players WHERE user_id = ?`, [userId]);

        const playerIds = players.map((p) => p.id);
        let journals = [];

        if (playerIds.length > 0) {
            const placeholders = playerIds.map(() => "?").join(",");
            const [journalRows] = await connection.query(
                `SELECT * FROM player_journals WHERE player_id IN (${placeholders})`,
                playerIds
            );

            journals = journalRows.reduce((acc, j) => {
                if (!acc[j.player_id]) acc[j.player_id] = [];
                acc[j.player_id].push({
                    gameStage: j.game_stage,
                    content: j.content,
                    createdAt: j.created_at,
                });
                return acc;
            }, {});
        }

        const playerData = players.map((p) => ({
            ...p,
            journalDatas: journals[p.id] || [],
        }));

        return NextResponse.json({
            user: {
                id: userInfo.user_id,
                name: userInfo.user_name,
                gender: userInfo.gender || "none",
                division: userInfo.division_name,
                witel: userInfo.witel_name,
            },
            players: playerData,
        });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// POST: buat player baru
export async function POST(req, { params }) {
    const data = await req.json().catch(() => ({}));
    const userId = await resolveUserId({ req, slug: params.slug, body: data });
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { game_stage_progress, target_company_selected } = data;

    if (game_stage_progress && typeof game_stage_progress !== "string") {
        return NextResponse.json({ error: "Invalid game_stage_progress" }, { status: 400 });
    }
    if (target_company_selected && typeof target_company_selected !== "string") {
        return NextResponse.json({ error: "Invalid target_company_selected" }, { status: 400 });
    }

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

// PUT: update progress/score/journal + sync ke elearning_events
export async function PUT(req, { params }) {
    const url = new URL(req.url);
    const { searchParams } = url;
    const data = await req.json().catch(() => ({}));

    const userId = await resolveUserId({ req, slug: params.slug, body: data });
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { playerId, gameStageProgress, journalEntry, scoreUpdate } = data;

    // event context dari body → fallback ke query (seamless link)
    let eventTag = data?.eventTag ?? searchParams.get("event-tag") ?? "simulation";
    let tags = Array.isArray(data?.tags) ? data.tags : null; // contoh: ["pretest-digistar"]
    const elearningId = data?.elearningId ?? searchParams.get("elearning-id") ?? null;
    const elearningType = data?.elearningType ?? searchParams.get("elearning-type") ?? null;

    if (!tags && eventTag) {
        tags = [String(eventTag).trim()].filter(Boolean);
    }

    if (!playerId) return NextResponse.json({ error: "playerId is required" }, { status: 400 });

    // Validasi journal
    if (journalEntry) {
        if (
            typeof journalEntry !== "object" ||
            typeof journalEntry.gameStage !== "string" ||
            typeof journalEntry.content !== "string"
        ) {
            return NextResponse.json({ error: "Invalid journalEntry format" }, { status: 400 });
        }
    }

    // whitelist kolom score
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

        // progress
        if (gameStageProgress && typeof gameStageProgress === "string") {
            await connection.execute(
                `UPDATE players SET game_stage_progress = ? WHERE id = ? AND user_id = ?`,
                [gameStageProgress, playerId, userId]
            );
        }

        // journal
        if (journalEntry) {
            await connection.execute(
                `INSERT INTO player_journals (player_id, game_stage, content) VALUES (?, ?, ?)`,
                [playerId, journalEntry.gameStage, journalEntry.content]
            );
        }

        // score fields
        for (const { field, value } of sanitizedScores) {
            await connection.execute(
                `UPDATE players SET ${field} = ? WHERE id = ? AND user_id = ?`,
                [value, playerId, userId]
            );
        }

        // ambil nilai terbaru
        const [rows] = await connection.execute(
            `
      SELECT
        prospecting_and_profiling_score,
        rapport_score,
        probing_score,
        solution_score,
        objection_and_closing_score,
        total_score,
        created_at
      FROM players
      WHERE id = ? AND user_id = ?
      LIMIT 1
    `,
            [playerId, userId]
        );
        if (!rows.length) return NextResponse.json({ error: "Player not found after update" }, { status: 404 });

        const p = rows[0];

        // hitung total jika belum ada / nol
        const computedTotal =
            Number(p.prospecting_and_profiling_score || 0) +
            Number(p.rapport_score || 0) +
            Number(p.probing_score || 0) +
            Number(p.solution_score || 0) +
            Number(p.objection_and_closing_score || 0);

        const t = Number(p.total_score);
        const total = Number.isFinite(t) && t > 0 ? t : computedTotal;

        // **persist total_score** ke tabel players biar konsisten
        await connection.execute(
            `UPDATE players SET total_score = ? WHERE id = ? AND user_id = ?`,
            [total, playerId, userId]
        );

        // sinkron ke elearning_events (ledger)
        try {
            const stagesMapped = {
                prospecting: Number(p.prospecting_and_profiling_score || 0),
                rapport: Number(p.rapport_score || 0),
                probing: Number(p.probing_score || 0),
                solution: Number(p.solution_score || 0),
                closing: Number(p.objection_and_closing_score || 0),
            };

            await writeSimulationScoresToEvents({
                userId: Number(userId),
                eventTag,      // dipakai jika 'tags' kosong
                tags,          // ex: ["pretest-digistar"]
                elearningId,
                elearningType,
                total,
                stages: stagesMapped,
                source: "players-put",
                // createdAt: p.created_at, // aktifkan kalau mau pakai timestamp awal player
            });
        } catch (syncErr) {
            console.warn("sync to elearning_events failed:", syncErr?.message || syncErr);
            return NextResponse.json({ message: "Player updated (sync warning)", syncWarning: true });
        }

        return NextResponse.json({ message: "Player updated", synced: true, tags });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// DELETE
export async function DELETE(req, { params }) {
    const userId = await resolveUserId({ req, slug: params.slug, body: null });
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const playerId = searchParams.get("playerId");
    if (!playerId) return NextResponse.json({ error: "playerId is required" }, { status: 400 });

    let connection;
    try {
        connection = await db.getConnection();
        await connection.execute(`DELETE FROM players WHERE id = ? AND user_id = ?`, [playerId, userId]);
        return NextResponse.json({ message: "Player deleted" });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}
