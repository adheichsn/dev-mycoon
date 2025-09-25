import { db } from "@/lib/db";

export async function pushScoreToMDL(playerId) {
    try {
        const [rows] = await db.query(
            `SELECT p.user_id, p.event_tag, p.elearning_id, p.elearning_type, p.last_score AS score
                FROM players p
                WHERE p.id = ? LIMIT 1`,
            [playerId]
        );

        if (rows.length === 0) throw new Error("Player not found");

        const player = rows[0];

        // kirim ke MDL
        const res = await fetch(`${process.env.MDL_BASE_URL}/external/mycoon/score`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${process.env.EXTERNAL_API_TOKEN}`,
            },
            body: JSON.stringify({
                event_tag: player.event_tag,
                elearning_id: player.elearning_id,
                elearning_type: player.elearning_type,
                user_id: player.user_id,
                score: player.score,
            }),
        });

        const data = await res.json();
        return { status: res.status, data };
    } catch (err) {
        console.error("pushScoreToMDL error:", err);
        return { status: 500, data: { message: err.message } };
    }
}
