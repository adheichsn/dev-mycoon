import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SECRET = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;

async function resolveUserId(slug) {
    if (/^\d+$/.test(slug)) return parseInt(slug, 10);
    try {
        const { payload } = await jwtVerify(slug, new TextEncoder().encode(SECRET));
        return payload?.id ?? null;
    } catch {
        return null;
    }
}

function classify(score) {
    const n = Number(score) || 0;
    if (n >= 16) return "gold";
    if (n >= 12) return "silver";
    if (n >= 8) return "bronze";
    return null;
}

function getFinalBadge({ gold, silver }) {
    if (gold === 5) return "Consultative Master";
    if (gold >= 3 && gold <= 4) return "Strategic Challenger";
    if ((gold >= 1 && gold <= 2) || silver >= 3) return "Engaged Collaborator";
    if (gold < 1 && silver < 3) return "Learning Advocate";
    return "Learning Advocate";
}

export async function GET(req, props) {
    const params = await props.params;
    const userId = await resolveUserId(params.slug);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // query options
    const { searchParams } = new URL(req.url);
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "1", 10))); // default: 1 (terbaru)
    const finalOnly = searchParams.get("finalOnly") === "1"; // hanya event yg final/ada score

    try {
        const [latestPlayer] = await db.execute(
            `SELECT id
       FROM players
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 1`,
            [userId]
        );

        // ===== BELUM ADA PLAYER =====
        if (!latestPlayer.length) {
            const [userRow] = await db.execute(
                `SELECT u.name AS user_name, u.gender, d.name AS division, w.name AS witel
         FROM users u
         LEFT JOIN divisions d ON u.division_id = d.id
         LEFT JOIN witels w ON u.witel_id = w.id
         WHERE u.id = ?`,
                [userId]
            );
            const user = userRow[0];

            // 1) coba ambil via VIEW latest per (user, elearn, tag)
            const whereFinal = finalOnly ? "AND (e.event_kind = 'final' OR e.score IS NOT NULL)" : "";
            const [ctxRows] = await db.execute(
                `SELECT 
            e.id AS event_id,
            e.user_id,
            e.attempt_id,
            e.event_tag,
            e.elearning_id,
            e.elearning_type,
            e.event_kind,
            e.step,
            e.score,
            e.external_role,
            e.source,
            e.created_at AS event_created_at,
            a.status AS attempt_status,
            a.progress AS attempt_progress,
            a.created_at AS attempt_created_at,
            a.heartbeat_at,
            a.submitted_at
         FROM user_elearning_latest_scores e
         LEFT JOIN elearning_attempts a ON a.id = e.attempt_id
         WHERE e.user_id = ?
           ${whereFinal}
         ORDER BY e.id DESC
         LIMIT ?`,
                [userId, limit]
            );

            let latestContexts = [];
            let elearningLatestTotalScore = 0;

            if (ctxRows.length) {
                latestContexts = ctxRows.map((r) => {
                    if (r.score != null && !isNaN(Number(r.score))) elearningLatestTotalScore += Number(r.score);
                    let progress = null;
                    try {
                        progress = typeof r.attempt_progress === "string" ? JSON.parse(r.attempt_progress) : r.attempt_progress;
                    } catch { }
                    const ctx = progress?.context || {};
                    const reqx = progress?.request || {};
                    return {
                        eventId: r.event_id,
                        attemptId: r.attempt_id,
                        eventTag: r.event_tag,
                        elearningId: r.elearning_id,
                        elearningType: r.elearning_type,
                        eventKind: r.event_kind,
                        step: r.step,
                        score: r.score,
                        externalRole: r.external_role,
                        source: r.source,
                        eventCreatedAt: r.event_created_at,
                        attempt: {
                            status: r.attempt_status,
                            createdAt: r.attempt_created_at,
                            heartbeatAt: r.heartbeat_at,
                            submittedAt: r.submitted_at,
                        },
                        context: {
                            callbackUrl: ctx?.callbackUrl ?? null,
                            scoreParam: ctx?.scoreParam ?? null,
                            rawQuery: reqx?.rawQuery ?? null,
                            userAgent: reqx?.userAgent ?? null,
                            ipAddress: reqx?.ipAddress ?? null,
                        },
                    };
                });
            }

            // 2) fallback langsung dari elearning_events (kalau VIEW tidak ada / kosong)
            if (latestContexts.length === 0) {
                const whereFinal2 = finalOnly ? "AND (e.event_kind = 'final' OR e.score IS NOT NULL)" : "";
                const [rawEv] = await db.execute(
                    `SELECT 
              e.id AS event_id, e.user_id, e.attempt_id,
              e.event_tag, e.elearning_id, e.elearning_type,
              e.event_kind, e.step, e.score, e.external_role, e.source, e.created_at AS event_created_at,
              a.status AS attempt_status, a.progress AS attempt_progress, a.created_at AS attempt_created_at,
              a.heartbeat_at, a.submitted_at
           FROM elearning_events e
           LEFT JOIN elearning_attempts a ON a.id = e.attempt_id
           WHERE e.user_id = ?
             ${whereFinal2}
           ORDER BY e.id DESC
           LIMIT ?`,
                    [userId, limit]
                );
                latestContexts = rawEv.map((r) => {
                    if (r.score != null && !isNaN(Number(r.score))) elearningLatestTotalScore += Number(r.score);
                    let progress = null;
                    try {
                        progress = typeof r.attempt_progress === "string" ? JSON.parse(r.attempt_progress) : r.attempt_progress;
                    } catch { }
                    const ctx = progress?.context || {};
                    const reqx = progress?.request || {};
                    return {
                        eventId: r.event_id,
                        attemptId: r.attempt_id,
                        eventTag: r.event_tag,
                        elearningId: r.elearning_id,
                        elearningType: r.elearning_type,
                        eventKind: r.event_kind,
                        step: r.step,
                        score: r.score,
                        externalRole: r.external_role,
                        source: r.source,
                        eventCreatedAt: r.event_created_at,
                        attempt: {
                            status: r.attempt_status,
                            createdAt: r.attempt_created_at,
                            heartbeatAt: r.heartbeat_at,
                            submittedAt: r.submitted_at,
                        },
                        context: {
                            callbackUrl: ctx?.callbackUrl ?? null,
                            scoreParam: ctx?.scoreParam ?? null,
                            rawQuery: reqx?.rawQuery ?? null,
                            userAgent: reqx?.userAgent ?? null,
                            ipAddress: reqx?.ipAddress ?? null,
                        },
                    };
                });
            }

            return NextResponse.json({
                user: {
                    name: user?.user_name ?? null,
                    gender: user?.gender ?? "none",
                    division: user?.division ?? null,
                    witel: user?.witel ?? null,
                },
                player: {
                    id: 0,
                    gameStageProgress: "None",
                    targetCompanySelected: null,
                    ivcaCompanyResult: null,
                    prospectingAndProfilingScore: 0,
                    rapportScore: 0,
                    probingScore: 0,
                    solutionScore: 0,
                    objectionAndClosingScore: 0,
                    totalScore: 0,
                    createdAt: null,
                    scenarioData: null,
                    journalDatas: [],
                    badgeEvaluation: {
                        evaluatedBadge: "",
                        medalStats: { gold: 0, silver: 0, bronze: 0 },
                    },
                },
                elearningLatestContexts: latestContexts,
                elearningLatestTotalScore, // sum skor dari contexts terpilih (respect limit/finalOnly)
            });
        }

        // ===== ADA PLAYER =====
        const playerId = latestPlayer[0].id;

        const [rows] = await db.execute(
            `SELECT 
          p.id AS player_id,
          p.attempt_id,
          p.game_stage_progress,
          p.target_company_selected,
          p.ivca_company_result,
          p.prospecting_and_profiling_score,
          p.rapport_score,
          p.probing_score,
          p.solution_score,
          p.objection_and_closing_score,
          p.scenario_json,
          p.created_at,
          u.name AS user_name,
          u.gender,
          d.name AS division,
          w.name AS witel
       FROM players p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN divisions d ON u.division_id = d.id
       LEFT JOIN witels w ON u.witel_id = w.id
       WHERE p.id = ?`,
            [playerId]
        );
        const row = rows[0];

        const [journals] = await db.execute(
            `SELECT game_stage, content, created_at
       FROM player_journals
       WHERE player_id = ?
       ORDER BY created_at ASC`,
            [playerId]
        );

        let scenarioData = null;
        try {
            scenarioData = typeof row.scenario_json === "string" ? JSON.parse(row.scenario_json) : row.scenario_json;
        } catch { }

        const mainScores = [
            row.prospecting_and_profiling_score,
            row.rapport_score,
            row.probing_score,
            row.solution_score,
            row.objection_and_closing_score,
        ].map((x) => Number(x) || 0);

        let gold = 0, silver = 0, bronze = 0;
        for (const s of mainScores) {
            const type = classify(s);
            if (type === "gold") gold++;
            else if (type === "silver") silver++;
            else if (type === "bronze") bronze++;
        }
        const badgeResult = { evaluatedBadge: getFinalBadge({ gold, silver, bronze }), medalStats: { gold, silver, bronze } };
        const playerTotalScore = mainScores.reduce((a, v) => a + v, 0);

        // Elearning block
        let elearning = {
            attemptId: row.attempt_id ?? null,
            attempt: null,
            events: [],
            context: null,
            totalScore: 0,
        };

        if (row.attempt_id) {
            const [attRows] = await db.execute(
                `SELECT 
            id, user_id, event_tag, elearning_id, elearning_type,
            status, progress, heartbeat_at, submitted_at, expires_at, created_at
         FROM elearning_attempts
         WHERE id = ?
         LIMIT 1`,
                [row.attempt_id]
            );
            const att = attRows[0];

            let progress = null;
            try {
                progress = typeof att?.progress === "string" ? JSON.parse(att.progress) : att?.progress;
            } catch { }

            const [evRows] = await db.execute(
                `SELECT 
            id AS event_id, event_kind, step, score, external_role,
            event_tag, elearning_id, elearning_type, source, created_at
         FROM elearning_events
         WHERE attempt_id = ?
         ORDER BY id ASC`,
                [row.attempt_id]
            );

            elearning.totalScore = evRows.reduce((acc, e) => acc + (Number(e.score) || 0), 0);
            elearning.attempt = att
                ? {
                    status: att.status,
                    createdAt: att.created_at,
                    heartbeatAt: att.heartbeat_at,
                    submittedAt: att.submitted_at,
                    expiresAt: att.expires_at,
                    eventTag: att.event_tag,
                    elearningId: att.elearning_id,
                    elearningType: att.elearning_type,
                }
                : null;

            elearning.events = evRows.map((e) => ({
                eventId: e.event_id,
                eventKind: e.event_kind,
                step: e.step,
                score: e.score,
                externalRole: e.external_role,
                eventTag: e.event_tag,
                elearningId: e.elearning_id,
                elearningType: e.elearning_type,
                source: e.source,
                createdAt: e.created_at,
            }));

            const ctx = progress?.context || {};
            const reqx = progress?.request || {};
            elearning.context = {
                eventTag: att?.event_tag ?? ctx?.eventTag ?? null,
                elearningId: att?.elearning_id ?? ctx?.elearningId ?? null,
                elearningType: att?.elearning_type ?? ctx?.elearningType ?? null,
                callbackUrl: ctx?.callbackUrl ?? null,
                scoreParam: ctx?.scoreParam ?? null,
                rawQuery: reqx?.rawQuery ?? null,
                userAgent: reqx?.userAgent ?? null,
                ipAddress: reqx?.ipAddress ?? null,
            };
        } else {
            // TANPA attempt → ambil event terbaru user (respect limit & finalOnly)
            const whereFinal3 = finalOnly ? "AND (e.event_kind = 'final' OR e.score IS NOT NULL)" : "";
            const [evRows] = await db.execute(
                `SELECT 
            id AS event_id, attempt_id, event_tag, elearning_id, elearning_type,
            event_kind, step, score, external_role, source, created_at
         FROM elearning_events e
         WHERE e.user_id = ? AND e.attempt_id IS NULL
           ${whereFinal3}
         ORDER BY e.id DESC
         LIMIT ?`,
                [userId, limit]
            );
            elearning.events = evRows;
            elearning.totalScore = evRows.reduce((a, e) => a + (Number(e.score) || 0), 0);
            elearning.context = null;
        }

        return NextResponse.json({
            user: {
                name: row.user_name,
                gender: row.gender ?? "none",
                division: row.division,
                witel: row.witel,
            },
            player: {
                id: row.player_id,
                gameStageProgress: row.game_stage_progress,
                targetCompanySelected: row.target_company_selected,
                ivcaCompanyResult: row.ivca_company_result,
                prospectingAndProfilingScore: mainScores[0],
                rapportScore: mainScores[1],
                probingScore: mainScores[2],
                solutionScore: mainScores[3],
                objectionAndClosingScore: mainScores[4],
                totalScore: playerTotalScore,
                createdAt: row.created_at,
                scenarioData,
                journalDatas: journals,
                badgeEvaluation: badgeResult,
            },
            elearning,
        });
    } catch (err) {
        return NextResponse.json(
            { error: "Failed to load latest player data", detail: err.message },
            { status: 500 }
        );
    }
}
