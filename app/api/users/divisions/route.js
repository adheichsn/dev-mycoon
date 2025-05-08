import { db } from "@/lib/db";

export async function GET(req) {
    try {
        const [divisions] = await db.query("SELECT * FROM divisions");
        return new Response(JSON.stringify(divisions), {
            status: 200,
            headers: { "Content-Type": "application/json" },
        });
    } catch (error) {
        console.error("Error fetching divisions:", error);
        return new Response(JSON.stringify({ message: "Error fetching divisions" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    }
}
