import { getConnection } from "@/lib/db";

export default async function handler(req, res) {
    if (req.method !== "GET") {
        return res.status(405).json({ error: "Method Not Allowed" });
    }

    try {
        const connection = await getConnection();

        const { range } = req.query;

        let rangeQuery = "";
        if (range === "7d") {
            rangeQuery = "WHERE p.created_at >= NOW() - INTERVAL 7 DAY";
        } else if (range === "30d") {
            rangeQuery = "WHERE p.created_at >= NOW() - INTERVAL 30 DAY";
        } // else all time

        const [rows] = await connection.execute(`
        SELECT
            u.id AS user_id,
            u.name,
            p.total_score,
            p.created_at
        FROM players p
        JOIN users u ON p.user_id = u.id
        ${rangeQuery}
        ORDER BY p.total_score DESC, p.created_at ASC
        LIMIT 100
        `);

        res.status(200).json({ leaderboard: rows });
    } catch (error) {
        console.error("Error fetching leaderboard:", error);
        res.status(500).json({ error: "Internal Server Error" });
    }
}
