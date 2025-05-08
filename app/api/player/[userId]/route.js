import { db } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET(req, props) {
    const params = await props.params;
    const { userId } = params;

    try {
        const connection = await db.getConnection();

        // 1. Ambil data user lengkap (termasuk division dan witel)
        const [userRows] = await connection.execute(`
            SELECT 
                users.id AS user_id,
                users.name AS user_name,
                divisions.name AS division_name,
                witels.name AS witel_name
            FROM users
            LEFT JOIN divisions ON users.division_id = divisions.id
            LEFT JOIN witels ON users.witel_id = witels.id
            WHERE users.id = ?
        `, [userId]);

        if (userRows.length === 0) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        const userInfo = userRows[0];

        // 2. Ambil semua player milik user
        const [players] = await connection.execute(`
            SELECT * FROM players WHERE user_id = ?
        `, [userId]);

        // 3. Ambil journal entries berdasarkan player_ids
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

        // 4. Gabungkan journal ke masing-masing player
        const playerData = players.map(player => ({
            ...player,
            journalDatas: journals[player.id] || []
        }));

        connection.release();

        return NextResponse.json({
            user: {
                id: userInfo.user_id,
                name: userInfo.user_name,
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
