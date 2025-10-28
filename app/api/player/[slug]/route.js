import { db } from '@/lib/db';
import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

// Util: ambil userId dari slug (angka langsung atau JWT)
async function getUserIdFromSlug(slug) {
    if (/^\d+$/.test(slug)) return slug;

    try {
        const { payload } = await jwtVerify(
            slug,
            new TextEncoder().encode(process.env.NEXTAUTH_SECRET)
        );
        return payload?.id ?? null;
    } catch {
        return null;
    }
}

// GET: Ambil data user + players
export async function GET(_, props) {
    const params = await props.params;
    const userId = await getUserIdFromSlug(params.slug);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const connection = await db.getConnection();

        const [userRows] = await connection.execute(`
            SELECT users.id AS user_id, users.name AS user_name, users.gender,
            divisions.name AS division_name, witels.name AS witel_name
            FROM users
            LEFT JOIN divisions ON users.division_id = divisions.id
            LEFT JOIN witels ON users.witel_id = witels.id
            WHERE users.id = ?
        `, [userId]);

        if (userRows.length === 0) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        const userInfo = userRows[0];

        const [players] = await connection.execute(`
            SELECT * FROM players WHERE user_id = ?
        `, [userId]);

        const playerIds = players.map(p => p.id);
        let journals = [];

        if (playerIds.length > 0) {
            const [journalRows] = await connection.query(`
                SELECT * FROM player_journals
                WHERE player_id IN (${playerIds.map(() => '?').join(',')})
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

        connection.release();

        return NextResponse.json({
            user: {
                id: userInfo.user_id,
                name: userInfo.user_name,
                gender: userInfo.gender || "none",
                division: userInfo.division_name,
                witel: userInfo.witel_name
            },
            players: playerData
        });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

// POST: Tambahkan player baru
export async function POST(req, props) {
    const params = await props.params;
    const userId = await getUserIdFromSlug(params.slug);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const data = await req.json();
    const { game_stage_progress, target_company_selected } = data;

    if (game_stage_progress && typeof game_stage_progress !== 'string') {
        return NextResponse.json({ error: 'Invalid game_stage_progress' }, { status: 400 });
    }

    if (target_company_selected && typeof target_company_selected !== 'string') {
        return NextResponse.json({ error: 'Invalid target_company_selected' }, { status: 400 });
    }

    try {
        const connection = await db.getConnection();

        // Fallback context (event_tag, elearning_id, mdl_user_id)
        let event_tag = ''; // default value
        let elearning_id = ''; // default value
        let elearning_type = ''; // default value
        let mdl_user_id = null;

        // Cek context terakhir untuk user ini di database
        const [[lastContext]] = await connection.query(`
            SELECT event_tag, elearning_id, elearning_type, mdl_user_id
            FROM players
            WHERE user_id = ?
            ORDER BY id DESC LIMIT 1
        `, [userId]);

        if (lastContext) {
            event_tag = event_tag || lastContext.event_tag || "";
            elearning_id = elearning_id || lastContext.elearning_id || "";
            elearning_type = elearning_type || lastContext.elearning_type || "";
            mdl_user_id = mdl_user_id || lastContext.mdl_user_id || null;
        }

        // Insert player baru dengan context yang sudah lengkap
        const [result] = await connection.execute(`
            INSERT INTO players (user_id, game_stage_progress, target_company_selected, event_tag, elearning_id, elearning_type, mdl_user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [userId, game_stage_progress || null, target_company_selected || null, event_tag, elearning_id, elearning_type, mdl_user_id]);

        connection.release();

        return NextResponse.json({ message: 'Player created', playerId: result.insertId });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

// PUT: Update progress, score, atau jurnal
export async function PUT(req, props) {
    const params = await props.params;
    const userId = await getUserIdFromSlug(params.slug);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const data = await req.json();
    const { playerId, gameStageProgress, journalEntry, scoreUpdate } = data;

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

    try {
        const connection = await db.getConnection();

        // Cek context terakhir untuk user ini (fallback context)
        let event_tag = '';
        let elearning_id = '';
        let elearning_type = '';
        let mdl_user_id = null;

        const [[lastContext]] = await connection.query(`
            SELECT event_tag, elearning_id, elearning_type, mdl_user_id
            FROM players
            WHERE user_id = ?
            ORDER BY id DESC LIMIT 1
        `, [userId]);

        if (lastContext) {
            event_tag = event_tag || lastContext.event_tag || "";
            elearning_id = elearning_id || lastContext.elearning_id || "";
            elearning_type = elearning_type || lastContext.elearning_type || "";
            mdl_user_id = mdl_user_id || lastContext.mdl_user_id || null;
        }

        // Update game_stage_progress
        if (gameStageProgress && typeof gameStageProgress === 'string') {
            await connection.execute(`
                UPDATE players SET game_stage_progress = ?
                WHERE id = ? AND user_id = ?
            `, [gameStageProgress, playerId, userId]);
        }

        // Update skor stage
        for (const { field, value } of sanitizedScores) {
            await connection.execute(`
                UPDATE players SET ${field} = ? WHERE id = ? AND user_id = ?
            `, [value, playerId, userId]);
        }

        // Update last_score (total skor)
        const [[playerData]] = await connection.query(`
            SELECT * FROM players WHERE id = ? AND user_id = ?
        `, [playerId, userId]);

        const totalScore =
            (playerData.prospecting_and_profiling_score || 0) +
            (playerData.rapport_score || 0) +
            (playerData.probing_score || 0) +
            (playerData.solution_score || 0) +
            (playerData.objection_and_closing_score || 0);

        // Update last_score
        await connection.execute(`
            UPDATE players SET last_score = ? WHERE id = ? AND user_id = ?
        `, [totalScore, playerId, userId]);

        connection.release();
        return NextResponse.json({ message: 'Player updated', totalScore });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

// DELETE: Hapus player
export async function DELETE(req, props) {
    const params = await props.params;
    const userId = await getUserIdFromSlug(params.slug);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const playerId = searchParams.get('playerId');

    if (!playerId) return NextResponse.json({ error: 'playerId is required' }, { status: 400 });

    try {
        const connection = await db.getConnection();

        await connection.execute(`
            DELETE FROM players WHERE id = ? AND user_id = ?
        `, [playerId, userId]);

        connection.release();
        return NextResponse.json({ message: 'Player deleted' });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
