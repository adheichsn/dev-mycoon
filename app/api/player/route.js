import { db } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function POST(req) {
    try {
        const body = await req.json();

        const {
            userId,
            gameStageProgress,
            targetCompanySelected,
            ivcaCompanyResult,
            prospectingAndProfilingScore = 0,
            rapportScore = 0,
            probingScore = 0,
            solutionScore = 0,
            objectionAndClosingScore = 0,
            journalDatas = []
        } = body;

        if (!userId) {
            return NextResponse.json({ error: "userId is required" }, { status: 400 });
        }

        const connection = await db.getConnection();
        await connection.beginTransaction();

        const [user] = await connection.execute(`SELECT id FROM users WHERE id = ?`, [userId]);
        if (user.length === 0) {
            throw new Error("User not found");
        }

        const [playerResult] = await connection.execute(`
            INSERT INTO players (
                user_id,
                game_stage_progress,
                target_company_selected,
                ivca_company_result,
                prospecting_and_profiling_score,
                rapport_score,
                probing_score,
                solution_score,
                objection_and_closing_score
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            userId,
            gameStageProgress || null,
            targetCompanySelected || null,
            ivcaCompanyResult || null,
            prospectingAndProfilingScore,
            rapportScore,
            probingScore,
            solutionScore,
            objectionAndClosingScore
        ]);

        const playerId = playerResult.insertId;

        for (const journal of journalDatas) {
            if (journal.gameStage && journal.content) {
                await connection.execute(`
                    INSERT INTO player_journals (player_id, game_stage, content)
                    VALUES (?, ?, ?)
                `, [playerId, journal.gameStage, journal.content]);
            }
        }

        await connection.commit();
        connection.release();

        return NextResponse.json({ message: 'Player data saved', playerId }, { status: 201 });

    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
