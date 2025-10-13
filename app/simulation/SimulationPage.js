"use client";
import { useEffect, useState } from "react";

export default function SimulationPage({
    accessToken,
    userId,
    email,
    eventTag,
    elearnId,
    elearnType,
    mydigilearnUserId,
}) {
    const [ready, setReady] = useState(false);

    const write = (k, v) => {
        if (v !== undefined && v !== null && v !== "") {
            try { localStorage.setItem(k, String(v)); } catch { }
        }
    };

    // 1) tulis dari props (kalau ada)
    useEffect(() => {
        write("access_token", accessToken);
        write("user_id", userId);
        write("user_email", email);
        write("event-tag", eventTag);
        write("elearning-id", elearnId);
        write("elearning-type", elearnType);
        if (mydigilearnUserId) {
            write("mydigilearn-user-id", mydigilearnUserId);
            write("mydigilearn_user_id", mydigilearnUserId);
        }
        setReady(true);
    }, [accessToken, userId, email, eventTag, elearnId, elearnType, mydigilearnUserId]);

    // 2) fallback: dengar token dari parent MDL via postMessage
    useEffect(() => {
        const allowed = new Set(["https://mydigilearn.id", "https://www.mydigilearn.id"]);
        const handler = (e) => {
            if (!allowed.has(e.origin)) return;
            const d = e.data || {};
            write("access_token", d.accessToken);
            write("user_id", d.userId);
            write("user_email", d.email);
            write("event-tag", d.eventTag);
            write("elearning-id", d.elearnId);
            write("elearning-type", d.elearnType);
            if (d.mydigilearnUserId) {
                write("mydigilearn-user-id", d.mydigilearnUserId);
                write("mydigilearn_user_id", d.mydigilearnUserId);
            }
            setReady(true);
        };
        window.addEventListener("message", handler);
        return () => window.removeEventListener("message", handler);
    }, []);

    // pastikan path yang punya spasi/kurung di-encode
    const gamePath = encodeURI(
        "/Game-based Learning Corpu (For-Server-MDL) (09022025 0849)/index.html"
    );

    return (
        <div className="w-screen h-screen overflow-x-hidden overflow-y-hidden m-0 p-0 relative">
            {ready ? (
                <iframe
                    src={gamePath}
                    className="absolute top-0 left-0 w-full h-full border-none"
                    allow="fullscreen"
                    allowFullScreen
                    title="Unity WebGL Fullscreen"
                />
            ) : (
                <div className="flex items-center justify-center w-full h-full">Loading…</div>
            )}
        </div>
    );
}
