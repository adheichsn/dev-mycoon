import { pushScoreToMDL } from "@/lib/pushScoreToMDL";

export async function POST(req, props) {
    const params = await props.params;
    const userId = await getUserIdFromSlug(params.slug);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const data = await req.json();
    const { game_stage_progress, target_company_selected, event_tag, elearning_id, elearning_type, score } = data;

    try {
        const connection = await db.getConnection();

        const [result] = await connection.execute(
            `INSERT INTO players (user_id, game_stage_progress, target_company_selected, event_tag, elearning_id, elearning_type, last_score)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [userId, game_stage_progress || null, target_company_selected || null, event_tag || null, elearning_id || null, elearning_type || null, score || null]
        );

        connection.release();

        // 🚀 auto push ke MDL
        if (score != null) {
            await pushScoreToMDL(result.insertId);
        }

        return NextResponse.json({ message: 'Player created', playerId: result.insertId });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
