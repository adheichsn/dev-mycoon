import { db } from '@/lib/db';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';

const JWT_SECRET = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;
const MDL_BASE_URL = process.env.MDL_BASE_URL;

// --- helper: ambil user & token MDL dari session / header ---
async function getUserAndMdlToken(req) {
    const session = await getServerSession(authOptions);
    if (session?.user?.id) {
        return {
            id: Number(session.user.id),
            email: session.user.email ?? null,
            mdlToken: session.user.token ?? null,
        };
    }

    // Fallback: Bearer <NextAuth JWT> di header (seperti implementasi awalmu)
    const authHeader = req.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
        try {
            const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
            return {
                id: Number(decoded.id),
                email: decoded.email ?? null,
                mdlToken: decoded.token ?? null,
            };
        } catch {
            /* ignore */
        }
    }
    return null;
}

// --- helper: kirim skor ke MDL ---
async function pushScoreToMDL({ token, eventTag, elearningId, elearningType, userId, score }) {
    if (!token || !MDL_BASE_URL) {
        return { sent: false, reason: 'missing token or MDL_BASE_URL' };
    }
    const url = `${MDL_BASE_URL}/external/mycoon/score`;
    const payload = {
        event_tag: eventTag,
        elearning_id: Number(elearningId),
        elearning_type: elearningType,
        user_id: Number(userId),
        score: Number(score) || 0,
    };

    try {
        const resp = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
        });
        const data = await resp.json().catch(() => ({}));
        return { sent: resp.ok, status: resp.status, data };
    } catch (e) {
        return { sent: false, error: String(e) };
    }
}

export async function POST(req) {
    const connection = await db.getConnection();

    try {
        // === AUTH ===
        const user = await getUserAndMdlToken(req);
        if (!user?.id) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
                status: 401, headers: { 'Content-Type': 'application/json' },
            });
        }

        const body = await req.json();
        const {
            gameStageProgress,
            targetCompanySelected,
            ivcaCompanyResult,
            prospectingAndProfilingScore = 0,
            rapportScore = 0,
            probingScore = 0,
            solutionScore = 0,
            objectionAndClosingScore = 0,

            lastStage = null,
            lastScore = null,
            durationSec = null,

            // override meta jika mau
            eventTag: eventTagOverride = null,
            elearningId: elearningIdOverride = null,
            elearningType: elearningTypeOverride = null,

            journalDatas = [],
            scenarioData = null,
            meta = null,
        } = body;

        // === META ELEARNING dari cookie (WAJIB await) atau override dari body ===
        const c = await cookies();
        const eventTag = eventTagOverride ?? c.get('event-tag')?.value ?? null;
        const elearningId = Number(elearningIdOverride ?? c.get('elearning-id')?.value ?? NaN);
        const elearningType = elearningTypeOverride ?? c.get('elearning-type')?.value ?? null;

        if (!eventTag || !Number.isFinite(elearningId)) {
            return new Response(JSON.stringify({ error: 'Missing elearning meta (eventTag/elearningId)' }), {
                status: 400, headers: { 'Content-Type': 'application/json' },
            });
        }

        // === validasi user di DB ===
        const [userRows] = await connection.execute(
            `SELECT id FROM users WHERE id = ?`, [user.id]
        );
        if (userRows.length === 0) {
            return new Response(JSON.stringify({ error: 'User not found' }), {
                status: 404, headers: { 'Content-Type': 'application/json' },
            });
        }

        await connection.beginTransaction();

        // 1) simpan attempt ke players
        const [playerResult] = await connection.execute(
            `
            INSERT INTO players (
                user_id,
                event_tag, elearning_id, elearning_type,
                game_stage_progress, target_company_selected, ivca_company_result,
                prospecting_and_profiling_score, rapport_score, probing_score, solution_score, objection_and_closing_score,
                scenario_json, last_stage, last_score, last_update
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            `,
            [
                user.id,
                eventTag, elearningId, elearningType,
                gameStageProgress || null, targetCompanySelected || null, ivcaCompanyResult || null,
                prospectingAndProfilingScore, rapportScore, probingScore, solutionScore, objectionAndClosingScore,
                scenarioData ? JSON.stringify(scenarioData) : null,
                lastStage, lastScore
            ]
        );
        const playerId = playerResult.insertId;

        // 2) journals (opsional)
        for (const j of journalDatas || []) {
            if (j.gameStage && j.content) {
                await connection.execute(
                    `INSERT INTO player_journals (player_id, game_stage, content) VALUES (?, ?, ?)`,
                    [playerId, j.gameStage, j.content]
                );
            }
        }

        // 3) ringkasan skor terbaik → user_scores (UPSERT)
        const bestScore = Number(
            lastScore ??
            ((prospectingAndProfilingScore | 0) + (rapportScore | 0) + (probingScore | 0) + (solutionScore | 0) + (objectionAndClosingScore | 0))
        ) || 0;

        await connection.execute(
            `
            INSERT INTO user_scores (user_id, event_tag, elearning_id, elearning_type, score, timestamp)
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON DUPLICATE KEY UPDATE score = GREATEST(score, VALUES(score)), timestamp = CURRENT_TIMESTAMP
            `,
            [user.id, eventTag, elearningId, elearningType, bestScore]
        );

        await connection.commit();

        // 4) kirim ke MDL (sesuai dokumentasi)
        const mdlSync = await pushScoreToMDL({
            token: user.mdlToken,            // dari session NextAuth
            eventTag,
            elearningId,
            elearningType,
            userId: user.id,
            score: bestScore,
        });

        return new Response(JSON.stringify({
            ok: true,
            playerId,
            summary: { userId: user.id, eventTag, elearningId, elearningType, bestScore, durationSec, meta },
            mdlSync, // buat monitoring
        }), { status: 201, headers: { 'Content-Type': 'application/json' } });

    } catch (err) {
        await connection.rollback();
        console.error('❌ Failed to save player:', err);
        return new Response(JSON.stringify({ error: 'Internal server error' }), {
            status: 500, headers: { 'Content-Type': 'application/json' },
        });
    } finally {
        connection.release();
    }
}
