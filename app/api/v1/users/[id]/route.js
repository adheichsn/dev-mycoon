import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req, { params }) {
    try {
        const apiKey = req.headers.get("x-api-key");
        if (!apiKey || apiKey !== process.env.MYCOON_API_KEY) {
            return NextResponse.json({ message: "invalid or missing api key" }, { status: 401 });
        }

        const id = Number(params.id);
        if (!id) {
            return NextResponse.json({ message: "invalid id" }, { status: 400 });
        }

        const [rows] = await db.query(`SELECT * FROM users WHERE id = ? LIMIT 1`, [id]);

        if (!rows.length) {
            return NextResponse.json({ message: "user not found" }, { status: 404 });
        }

        return NextResponse.json(rows[0]);
    } catch (err) {
        console.error("GET /users/:id error:", err);
        return NextResponse.json({ message: "internal error" }, { status: 500 });
    }
}
