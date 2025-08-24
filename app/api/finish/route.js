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

    const uidFromBearer = readBearerUserId(req);
    if (uidFromBearer && uidFromBearer !== uid) {
        return Response.json({ error: 'Auth mismatch' }, { status: 401 });
    }

    const { finalScore } = (await req.json()) || {};

    const conn = await db.getConnection();
    try {
        // Validasi attempt
        const [attRows] = await conn.query(
            `SELECT * FROM elearning_attempts WHERE id=? AND user_id=? LIMIT 1`,
            [aid, uid]
        );
        if (attRows.length === 0 || attRows[0].status !== 'active') {
            return Response.json({ error: 'Attempt invalid' }, { status: 409 });
        }
        const att = attRows[0];

        // Pastikan player ada
        const [pRows] = await conn.query(
            `SELECT id, total_score FROM players WHERE user_id=? AND attempt_id=? LIMIT 1`,
            [uid, aid]
        );
        let playerId = pRows[0]?.id;
        const scoreToSave = (typeof finalScore === 'number')
            ? finalScore
            : (pRows[0]?.total_score ?? 0);

        if (!playerId) {
            const [ins] = await conn.query(
                `INSERT INTO players (user_id, attempt_id, game_stage_progress, total_score)
                VALUES (?,?, 'done', ?)`,
                [uid, aid, scoreToSave]
            );
            playerId = ins.insertId;
        } else {
            await conn.query(
                `UPDATE players SET game_stage_progress='done', total_score=? WHERE id=?`,
                [scoreToSave, playerId]
            );
        }

        // Ledger final
        await conn.query(
            `INSERT INTO elearning_events
            (attempt_id, user_id, event_tag, elearning_id, elearning_type, score, event_kind, source, created_at)
            VALUES (?,?, ?, ?, ?, ?, 'final', 'game', NOW())`,
            [aid, uid, att.event_tag, att.elearning_id, att.elearning_type, scoreToSave]
        );

        // Tutup attempt
        await conn.query(
            `UPDATE elearning_attempts SET status='submitted', submitted_at=NOW() WHERE id=?`,
            [aid]
        );

        return Response.json({ ok: true, playerId, totalScore: scoreToSave });
    } catch (e) {
        console.error('finish error', e);
        return Response.json({ error: 'Server error' }, { status: 500 });
    } finally {
        conn.release();
    }
}
