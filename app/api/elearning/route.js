import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

export async function GET() {
    const session = await getServerSession(authOptions);
    const accessToken = session?.user?.token ?? null;

    const c = await cookies();

    const data = {
        token: accessToken,
        eventTag: c.get("event-tag")?.value ?? null,
        elearningId: c.get("elearning-id")?.value ?? null,
        elearningType: c.get("elearning-type")?.value ?? null,
        callbackUrl: c.get("callbackUrl")?.value ?? null,
    };

    return NextResponse.json(data);
}

export async function DELETE() {
    const res = NextResponse.json({ ok: true });
    const c = await cookies();
    c.delete("event-tag");
    c.delete("elearning-id");
    c.delete("elearning-type");
    c.delete("callbackUrl");
    return res;
}
