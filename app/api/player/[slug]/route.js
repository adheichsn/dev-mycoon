import { db } from '@/lib/db';
import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { writeSimulationScoresToEvents } from '@/app/utils/syncPlayersToEvents';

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
        LEFT JOIN witels    ON users.witel_id    = witels.id
        WHERE users.id = ?
        `, [userId]);

        if (userRows.length === 0) {
            connection.release();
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

        const [result] = await connection.execute(`
        INSERT INTO players (user_id, game_stage_progress, target_company_selected)
        VALUES (?, ?, ?)
        `, [userId, game_stage_progress || null, target_company_selected || null]);

        connection.release();

        // Catatan: biasanya skor belum ada saat create, jadi belum disinkron di sini.
        return NextResponse.json({ message: 'Player created', playerId: result.insertId });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

// PUT: Update progress, score, atau jurnal + sinkron ke elearning_events
export async function PUT(req, props) {
    const params = await props.params;
    const userId = await getUserIdFromSlug(params.slug);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const data = await req.json();
    const { playerId, gameStageProgress, journalEntry, scoreUpdate } = data;

    // ⬇️ Opsional param untuk sinkronisasi ke elearning_events
    const eventTag = data?.eventTag || "simulation";
    const tags = Array.isArray(data?.tags) ? data.tags : null; // mis. ["pretest","materi","posttest"]
    const elearningId = data?.elearningId ?? null;
    const elearningType = data?.elearningType ?? null;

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

        // 🔽 Ambil nilai terbaru dari players (sesudah update) untuk disinkronkan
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

        connection.release();

        if (!rows.length) {
            return NextResponse.json({ error: 'Player not found after update' }, { status: 404 });
        }

        const p = rows[0];

        // Hitung total jika belum ada (atau biarkan saja pakai total_score yang sudah ada)
        const computedTotal =
            (Number(p.prospecting_and_profiling_score || 0)) +
            (Number(p.rapport_score || 0)) +
            (Number(p.probing_score || 0)) +
            (Number(p.solution_score || 0)) +
            (Number(p.objection_and_closing_score || 0));

        const total = Number.isFinite(Number(p.total_score)) ? Number(p.total_score) : computedTotal;

        // ⬇️ Sinkron ke elearning_events (pakai satu tag atau banyak tags)
        try {
            await writeSimulationScoresToEvents({
                userId: Number(userId),
                eventTag,         // dipakai jika `tags` kosong
                tags,             // jika diisi array → semua tag dapat total + subtag
                elearningId,
                elearningType,
                total,
                stages: {
                    prospecting: Number(p.prospecting_and_profiling_score || 0),
                    rapport: Number(p.rapport_score || 0),
                    probing: Number(p.probing_score || 0),
                    solution: Number(p.solution_score || 0),
                    closing: Number(p.objection_and_closing_score || 0),
                },
                source: "players-put",
                // createdAt: p.created_at, // kalau mau samakan timestamp awal player
            });
        } catch (syncErr) {
            console.warn("sync to elearning_events failed:", syncErr?.message || syncErr);
            // tetap kembalikan 200 agar update players tidak dianggap gagal
            return NextResponse.json({ message: 'Player updated (sync warning)', syncWarning: true });
        }

        return NextResponse.json({ message: 'Player updated', synced: true });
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
