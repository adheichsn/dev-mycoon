"use client";
import { useEffect, useState } from "react";

export default function SimulationPage({
    accessToken,
    userId,
    email,
    eventTag,
    elearnId,
    elearnType,
    mydigilearnUserId, // <-- TERIMA prop-nya
}) {
    const [ready, setReady] = useState(false);

    useEffect(() => {
        try {
            if (accessToken) localStorage.setItem("access_token", String(accessToken));
            if (userId) localStorage.setItem("user_id", String(userId));
            if (email) localStorage.setItem("user_email", String(email));

            if (eventTag) localStorage.setItem("event-tag", String(eventTag));
            if (elearnId) localStorage.setItem("elearning-id", String(elearnId));
            if (elearnType) localStorage.setItem("elearning-type", String(elearnType));

            if (mydigilearnUserId) {
                localStorage.setItem("mydigilearn-user-id", String(mydigilearnUserId));
                localStorage.setItem("mydigilearn_user_id", String(mydigilearnUserId));
            }
        } catch {
            // ignore storage errors (Safari private mode, etc.)
        }

        setReady(true);
    }, [
        accessToken,
        userId,
        email,
        eventTag,
        elearnId,
        elearnType,
        mydigilearnUserId, // <-- MASUK di deps supaya tidak ReferenceError
    ]);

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
                    title="Unity WebGL Fullscreen"
                />
            ) : (
                <div className="flex items-center justify-center w-full h-full">Loading…</div>
            )}
        </div>
    );
}
