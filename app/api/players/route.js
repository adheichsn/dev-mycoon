import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function GET() {
    try {
        const [players] = await db.query(`
            SELECT id, name, jumlah_ketukan, waktu_penyelesaian
            FROM players
            ORDER BY waktu_penyelesaian ASC
        `);

        return NextResponse.json(players);
    } catch (error) {
        console.error("Error fetching players:", error);
        return NextResponse.json({ error: "Gagal mengambil data pemain" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const { name, jumlah_ketukan, waktu_penyelesaian } = await req.json();

        if (!name || !jumlah_ketukan || !waktu_penyelesaian) {
            return NextResponse.json({ error: "Semua field harus diisi!" }, { status: 400 });
        }

        await db.query(
            "INSERT INTO players (name, jumlah_ketukan, waktu_penyelesaian) VALUES (?, ?, ?)",
            [name, jumlah_ketukan, waktu_penyelesaian]
        );

        return NextResponse.json({ message: "Data pemain berhasil ditambahkan" });
    } catch (error) {
        console.error("Error adding player:", error);
        return NextResponse.json({ error: "Gagal menambahkan pemain" }, { status: 500 });
    }
}
