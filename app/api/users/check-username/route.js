import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function POST(req) {
    const { username, id } = await req.json();

    const [[existing]] = await db.query(
        "SELECT id FROM users WHERE username = ? AND id != ?",
        [username, id || 0]
    );

    return NextResponse.json({ exists: !!existing });
}
