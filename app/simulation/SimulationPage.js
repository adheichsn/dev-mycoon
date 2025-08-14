import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";

export default async function SimulationPages({ searchParams }) {
    const session = await getServerSession(authOptions);

    if (session && session.user?.role === "user") {
        const iframeSrc = encodeURI(
            "/Game-based Learning Corpu (For-Server-MDL) (08082025 1318)/index.html"
        );
        return (
            <div className="w-screen h-screen overflow-hidden m-0 p-0 relative">
                <iframe
                    src={iframeSrc}
                    className="absolute inset-0 w-full h-full border-0"
                    allowFullScreen
                    allow="fullscreen; autoplay; encrypted-media; microphone; camera; clipboard-read; clipboard-write"
                    referrerPolicy="no-referrer"
                    title="Unity WebGL Fullscreen"
                />
            </div>
        );
    }

    const token = searchParams?.token;
    if (token) {
        const forward = new URLSearchParams();
        ["token", "event-tag", "elearning-id", "elearning-type"].forEach((k) => {
            const v = searchParams?.[k];
            if (v) forward.set(k, v);
        });
        forward.set("callbackUrl", "/simulation");

        redirect(`/sso?${forward.toString()}`);
    }

    redirect("/pages/login");
}
