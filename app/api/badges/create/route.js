import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function POST(req) {
    const { label, description, image_url } = await req.json();
    if (!label || !image_url) {
        return NextResponse.json({ error: "Label and image URL required" }, { status: 400 });
    }

    try {
        await db.query(
            `INSERT INTO badges (label, description, image_url) VALUES (?, ?, ?)`,
            [label, description || "", image_url]
        );

        return NextResponse.json({ message: "Badge created" }, { status: 201 });
    } catch (err) {
        console.error("POST /badges/create error:", err);
        return NextResponse.json({ error: "Database error" }, { status: 500 });
    }
}
