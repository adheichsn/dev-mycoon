import { getToken } from 'next-auth/jwt';
import { jwtVerify } from 'jose';
import { db } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET(req) {
    let userId = null;

    // 1. Coba ambil token dari NextAuth session (cookie atau bearer)
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    if (token?.id) {
        userId = token.id;
    }

    // 2. Kalau token NextAuth gagal, coba baca customToken dari Authorization
    if (!userId) {
        const authHeader = req.headers.get('authorization');
        const bearerToken = authHeader?.split(' ')[1];

        if (bearerToken) {
            try {
                const { payload } = await jwtVerify(
                    bearerToken,
                    new TextEncoder().encode(process.env.NEXTAUTH_SECRET)
                );

                if (payload?.id) {
                    userId = payload.id;
                }
            } catch (err) {
                console.error('CustomToken invalid:', err.message);
            }
        }
    }

    // 3. Kalau tetap nggak dapat userId, return unauthorized
    if (!userId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 4. Lanjut fetch data user & players
    try {
        const connection = await db.getConnection();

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
