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

    const {
        step,                 // mis. "probing", "closing"
        stageProgress,        // mis. "stage-2"
        partialScores = {},   // { prospecting_and_profiling_score, rapport_score, ... }
        totalScore,           // optional: running total
        progressPayload       // optional: object snapshot state
    } = (await req.json()) || {};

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

        // Update players (hanya kolom yang dikirim)
        const sets = [];
        const vals = [];
        if (stageProgress) { sets.push('game_stage_progress=?'); vals.push(stageProgress); }

        const cols = [
            'prospecting_and_profiling_score',
            'rapport_score',
            'probing_score',
            'solution_score',
            'objection_and_closing_score',
            'total_score'
        ];
        cols.forEach((col) => {
            const v = (col === 'total_score') ? totalScore : partialScores[col];
            if (typeof v === 'number') { sets.push(`${col}=?`); vals.push(v); }
        });
        if (sets.length) {
            await conn.query(`UPDATE players SET ${sets.join(', ')} WHERE id=?`, [...vals, playerId]);
        }

        // Ledger progress
        let runningScore =
            (typeof totalScore === 'number') ? totalScore : (pRows[0]?.total_score ?? null);

        // Kalau barusan kita UPDATE players (ada `sets.length`) & tidak ada totalScore dari body,
        // refresh total_score dari DB agar nilai paling baru yang tercatat.
        if (typeof totalScore !== 'number' && sets.length) {
            const [pNow] = await conn.query(`SELECT total_score FROM players WHERE id=?`, [playerId]);
            runningScore = (pNow[0]?.total_score ?? runningScore);
        }

        // Ledger progress — sekarang tidak akan NULL lagi
        await conn.query(
            `INSERT INTO elearning_events
                (attempt_id, user_id, event_tag, elearning_id, elearning_type, score, event_kind, step, source, created_at)
                VALUES (?,?, ?, ?, ?, ?, 'progress', ?, 'game', NOW())`,
            [
                aid, uid,
                att.event_tag, att.elearning_id, att.elearning_type,
                runningScore,
                step || null
            ]
        );

        // Simpan snapshot progress & heartbeat
        await conn.query(
            `UPDATE elearning_attempts SET progress=?, heartbeat_at=NOW() WHERE id=?`,
            [progressPayload ? JSON.stringify(progressPayload) : att.progress, aid]
        );

        return Response.json({ ok: true, playerId });
    } catch (e) {
        console.error('progress error', e);
        return Response.json({ error: 'Server error' }, { status: 500 });
    } finally {
        conn.release();
    }
}
