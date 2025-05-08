import { db } from "@/lib/db";

export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const division_id = searchParams.get("division_id");

    if (!division_id) {
        return new Response(JSON.stringify({ message: "Division ID is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
        });
    }

    try {
        const [witels] = await db.query(
            "SELECT id, name FROM witels WHERE division_id = ?",
            [division_id]
        );
        return new Response(JSON.stringify(witels), {
            status: 200,
            headers: { "Content-Type": "application/json" },
        });
    } catch (error) {
        console.error("Error fetching witels:", error);
        return new Response(JSON.stringify({ message: "Error fetching witels" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    }
}
