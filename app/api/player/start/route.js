import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { db } from '@/lib/db';

function readAttemptInline() {
    const tok = cookies().get('attempt')?.value;
    if (!tok) return null;
    try {
        return jwt.verify(tok, process.env.NEXTAUTH_SECRET);
    } catch {
        return null;
    }
}

function readBearerUserId(req) {
    const h = req.headers.get('authorization') || '';
    const m = /^Bearer\s+(.+)$/.exec(h);
    if (!m) return null;
    try {
        const p = jwt.verify(m[1], process.env.NEXTAUTH_SECRET);
        return p?.id || p?.uid || null;
    } catch {
        return null;
    }
}

export async function POST(req) {
    const sess = readAttemptInline();
    if (!sess) return Response.json({ error: 'No attempt' }, { status: 401 });
    const { aid, uid } = sess;

    // (Opsional) validasi Bearer dari localStorage (Unity)
    const uidFromBearer = readBearerUserId(req);
    if (uidFromBearer && uidFromBearer !== uid) {
        return Response.json({ error: 'Auth mismatch' }, { status: 401 });
    }

    const conn = await db.getConnection();
    try {
        // Validasi attempt aktif
        const [attRows] = await conn.query(
            `SELECT id, status FROM elearning_attempts WHERE id=? AND user_id=? LIMIT 1`,
            [aid, uid]
        );
        if (attRows.length === 0 || attRows[0].status !== 'active') {
            return Response.json({ error: 'Attempt invalid' }, { status: 409 });
        }

        // Upsert player untuk attempt ini
        const [pRows] = await conn.query(
            `SELECT id FROM players WHERE user_id=? AND attempt_id=? LIMIT 1`,
            [uid, aid]
        );
        let playerId = pRows[0]?.id;
        if (!playerId) {
            const [ins] = await conn.query(
                `INSERT INTO players (user_id, attempt_id, game_stage_progress, total_score)
                VALUES (?,?, 'start', 0)`,
                [uid, aid]
            );
            playerId = ins.insertId;
        }

        // Heartbeat attempt
        await conn.query(`UPDATE elearning_attempts SET heartbeat_at=NOW() WHERE id=?`, [aid]);

        return Response.json({ ok: true, attemptId: aid, playerId });
    } catch (e) {
        console.error('players/start error', e);
        return Response.json({ error: 'Server error' }, { status: 500 });
    } finally {
        conn.release();
    }
}
