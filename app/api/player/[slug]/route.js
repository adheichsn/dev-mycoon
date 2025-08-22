import { db } from '@/lib/db';
import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { writeSimulationScoresToEvents } from '@/app/utils/syncPlayersToEvents';

// === Token verification setup (MDL + NEXTAUTH) ===
const SECRET_ELEARN = process.env.JWT_SECRET
    ? new TextEncoder().encode(process.env.JWT_SECRET)
    : null;
const SECRET_NEXTAUTH = process.env.NEXTAUTH_SECRET
    ? new TextEncoder().encode(process.env.NEXTAUTH_SECRET)
    : null;
const ISSUER = process.env.ELEARNING_TOKEN_ISSUER || 'mydigilearn';
const AUDIENCE = process.env.ELEARNING_TOKEN_AUDIENCE || 'smarteye';

async function verifyWith(secret, token, opts = {}) {
    if (!secret || !token) return null;
    try {
        const { payload } = await jwtVerify(token, secret, opts);
        return payload;
    } catch {
        return null;
    }
}

function getIncomingToken(req, searchParams, body) {
    const fromBody = body?.token;
    const fromQuery = searchParams.get('token');
    const auth = req.headers.get('authorization');
    const fromHeader = auth && auth.startsWith('Bearer ') ? auth.slice(7) : null;
    return fromBody || fromQuery || fromHeader || null;
}

async function resolveUserId({ req, slug, body }) {
    // 1) slug angka
    if (/^\d+$/.test(slug)) return String(slug);

    const url = new URL(req.url);
    const token = getIncomingToken(req, url.searchParams, body);

    // 2) MDL token dari header/query/body
    if (token) {
        let p = await verifyWith(SECRET_ELEARN, token, { issuer: ISSUER, audience: AUDIENCE });
        if (!p && SECRET_NEXTAUTH) p = await verifyWith(SECRET_NEXTAUTH, token);
        if (p) {
            let userId = p.id || p.sub || null;
            if (!userId && p.email) {
                const [u] = await db.query('SELECT id FROM users WHERE email = ?', [p.email]);
                if (u?.length) userId = String(u[0].id);
            }
            if (userId) return String(userId);
        }
    }

    // 3) Coba anggap slug sendiri adalah token (MDL dulu, lalu NEXTAUTH)
    let p = await verifyWith(SECRET_ELEARN, slug, { issuer: ISSUER, audience: AUDIENCE });
    if (!p && SECRET_NEXTAUTH) p = await verifyWith(SECRET_NEXTAUTH, slug);
    if (p) {
        let userId = p.id || p.sub || null;
        if (!userId && p.email) {
            const [u] = await db.query('SELECT id FROM users WHERE email = ?', [p.email]);
            if (u?.length) userId = String(u[0].id);
        }
        if (userId) return String(userId);
    }

    return null;
}

// ============== HANDLERS ==============

// GET: Ambil data user + players
export async function GET(req, { params }) {
    const userId = await resolveUserId({ req, slug: params.slug, body: null });
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let connection;
    try {
        connection = await db.getConnection();

        const [userRows] = await connection.execute(`
        SELECT users.id AS user_id, users.name AS user_name, users.gender,
            divisions.name AS division_name, witels.name AS witel_name
        FROM users
        LEFT JOIN divisions ON users.division_id = divisions.id
        LEFT JOIN witels    ON users.witel_id    = witels.id
        WHERE users.id = ?
        `, [userId]);

        if (userRows.length === 0) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        const userInfo = userRows[0];

        const [players] = await connection.execute(`
      SELECT * FROM players WHERE user_id = ?
    `, [userId]);

        const playerIds = players.map(p => p.id);
        let journals = [];

        if (playerIds.length > 0) {
            const placeholders = playerIds.map(() => '?').join(',');
            const [journalRows] = await connection.query(`
        SELECT * FROM player_journals
        WHERE player_id IN (${placeholders})
        `, playerIds);

            journals = journalRows.reduce((acc, journal) => {
                if (!acc[journal.player_id]) acc[journal.player_id] = [];
                acc[journal.player_id].push({
                    gameStage: journal.game_stage,
                    content: journal.content,
                    createdAt: journal.created_at
                });
                return acc;
            }, {});
        }

        const playerData = players.map(player => ({
            ...player,
            journalDatas: journals[player.id] || []
        }));

        return NextResponse.json({
            user: {
                id: userInfo.user_id,
                name: userInfo.user_name,
                gender: userInfo.gender || 'none',
                division: userInfo.division_name,
                witel: userInfo.witel_name
            },
            players: playerData
        });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// POST: Tambahkan player baru
export async function POST(req, { params }) {
    const data = await req.json().catch(() => ({}));
    const userId = await resolveUserId({ req, slug: params.slug, body: data });
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { game_stage_progress, target_company_selected } = data;

    if (game_stage_progress && typeof game_stage_progress !== 'string') {
        return NextResponse.json({ error: 'Invalid game_stage_progress' }, { status: 400 });
    }
    if (target_company_selected && typeof target_company_selected !== 'string') {
        return NextResponse.json({ error: 'Invalid target_company_selected' }, { status: 400 });
    }

    let connection;
    try {
        connection = await db.getConnection();

        const [result] = await connection.execute(`
            INSERT INTO players (user_id, game_stage_progress, target_company_selected)
            VALUES (?, ?, ?)
        `, [userId, game_stage_progress || null, target_company_selected || null]);

        return NextResponse.json({ message: 'Player created', playerId: result.insertId });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// PUT: Update progress/score/jurnal + sinkron ke elearning_events
export async function PUT(req, { params }) {
    const url = new URL(req.url);
    const { searchParams } = url;
    const data = await req.json().catch(() => ({}));

    const userId = await resolveUserId({ req, slug: params.slug, body: data });
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { playerId, gameStageProgress, journalEntry, scoreUpdate } = data;

    // Ambil dari body dulu; kalau kosong fallback ke query (seamless link)
    let eventTag = data?.eventTag ?? searchParams.get('event-tag') ?? 'simulation';
    let tags = Array.isArray(data?.tags) ? data.tags : null; // mis. ["pretest-digistar"]
    const stageFromQuery = searchParams.get('stage'); // opsional, tidak dipakai langsung di bawah
    let elearningId = data?.elearningId ?? searchParams.get('elearning-id') ?? null;
    let elearningType = data?.elearningType ?? searchParams.get('elearning-type') ?? null;

    // Jika tags belum ada tapi eventTag ada → jadikan single tag
    if (!tags && eventTag) {
        tags = [String(eventTag).trim()].filter(Boolean);
    }

    if (!playerId) return NextResponse.json({ error: 'playerId is required' }, { status: 400 });

    // Validasi journal
    if (journalEntry) {
        if (
            typeof journalEntry !== 'object' ||
            typeof journalEntry.gameStage !== 'string' ||
            typeof journalEntry.content !== 'string'
        ) {
            return NextResponse.json({ error: 'Invalid journalEntry format' }, { status: 400 });
        }
    }

    // Valid score fields (whitelist)
    const validScoreFields = [
        'prospecting_and_profiling_score',
        'rapport_score',
        'probing_score',
        'solution_score',
        'objection_and_closing_score'
    ];

    const sanitizedScores = [];
    if (scoreUpdate && typeof scoreUpdate === 'object') {
        for (const [field, value] of Object.entries(scoreUpdate)) {
            if (validScoreFields.includes(field) && typeof value === 'number') {
                sanitizedScores.push({ field, value });
            } else {
                return NextResponse.json({ error: `Invalid score field: ${field}` }, { status: 400 });
            }
        }
    }

    let connection;
    try {
        connection = await db.getConnection();

        if (gameStageProgress && typeof gameStageProgress === 'string') {
            await connection.execute(`
        UPDATE players SET game_stage_progress = ?
        WHERE id = ? AND user_id = ?
        `, [gameStageProgress, playerId, userId]);
        }

        if (journalEntry) {
            await connection.execute(`
        INSERT INTO player_journals (player_id, game_stage, content)
        VALUES (?, ?, ?)
        `, [playerId, journalEntry.gameStage, journalEntry.content]);
        }

        for (const { field, value } of sanitizedScores) {
            await connection.execute(`
            UPDATE players SET ${field} = ? WHERE id = ? AND user_id = ?
        `, [value, playerId, userId]);
        }

        // Ambil nilai terbaru dari players sesudah update
        const [rows] = await connection.execute(`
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
        `, [playerId, userId]);

        if (!rows.length) {
            return NextResponse.json({ error: 'Player not found after update' }, { status: 404 });
        }

        const p = rows[0];

        // Hitung total jika belum ada
        const computedTotal =
            (Number(p.prospecting_and_profiling_score || 0)) +
            (Number(p.rapport_score || 0)) +
            (Number(p.probing_score || 0)) +
            (Number(p.solution_score || 0)) +
            (Number(p.objection_and_closing_score || 0));

        const t = Number(p.total_score);
        const total = (Number.isFinite(t) && t > 0) ? t : computedTotal;

        // Sinkron ke elearning_events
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
                eventTag,       // dipakai jika tags kosong (namun di atas sudah auto-isi dari query)
                tags,           // contoh: ["pretest-digistar"] dari ?event-tag=...
                elearningId,
                elearningType,
                total,
                stages: stagesMapped,
                source: 'players-put',
                // createdAt: p.created_at, // aktifkan jika perlu samakan timestamp
            });
        } catch (syncErr) {
            console.warn('sync to elearning_events failed:', syncErr?.message || syncErr);
            return NextResponse.json({ message: 'Player updated (sync warning)', syncWarning: true });
        }

        return NextResponse.json({ message: 'Player updated', synced: true, tags });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}

// DELETE: Hapus player
export async function DELETE(req, { params }) {
    const userId = await resolveUserId({ req, slug: params.slug, body: null });
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const playerId = searchParams.get('playerId');

    if (!playerId) return NextResponse.json({ error: 'playerId is required' }, { status: 400 });

    let connection;
    try {
        connection = await db.getConnection();

        await connection.execute(`
            DELETE FROM players WHERE id = ? AND user_id = ?
        `, [playerId, userId]);

        return NextResponse.json({ message: 'Player deleted' });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    } finally {
        if (connection) connection.release();
    }
}
