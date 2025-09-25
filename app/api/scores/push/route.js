// app/api/scores/push/route.js
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { pushScoreToMDL } from "@/lib/pushScoreToMDL";

export async function POST(req) {
    const session = await getServerSession(authOptions);

    // hanya admin
    if (!session || session.user.role !== "admin") {
        return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    try {
        const { playerId } = await req.json();

        if (!playerId) {
            return NextResponse.json({ message: "Missing playerId" }, { status: 400 });
        }

        const result = await pushScoreToMDL(playerId);
        return NextResponse.json(result.data, { status: result.status });
    } catch (err) {
        console.error("API push error:", err);
        return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
    }
}
