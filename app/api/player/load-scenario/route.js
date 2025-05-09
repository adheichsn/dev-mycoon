import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const playerId = searchParams.get("playerId");

    if (!playerId) {
        return NextResponse.json({ message: "playerId must be sent in the query" }, { status: 400 });
    }

    try {
        const [rows] = await db.execute(
            `SELECT scenario_json FROM players WHERE id = ?`,
            [playerId]
        );

        if (!rows.length || !rows[0].scenario_json) {
            return NextResponse.json({ message: "Scenario data not found." }, { status: 404 });
        }

        const scenarioRaw = rows[0].scenario_json;
        const scenario = typeof scenarioRaw === "string"
            ? JSON.parse(scenarioRaw)
            : scenarioRaw;

        return NextResponse.json(scenario);
    } catch (err) {
        console.error("Error loading scenario:", err);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
