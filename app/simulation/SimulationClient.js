"use client";
import { useEffect, useState, useRef } from "react";

export default function SimulationClient({ accessToken }) {
    const [ready, setReady] = useState(false);
    const started = useRef(false);

    useEffect(() => {
        (async () => {
            try {
                if (accessToken) {
                    localStorage.setItem("accessToken", accessToken);
                    localStorage.setItem("extToken", accessToken);
                    localStorage.setItem("token", accessToken);
                    localStorage.setItem("Authorization", `Bearer ${accessToken}`);
                } else {
                    localStorage.removeItem("accessToken");
                    localStorage.removeItem("extToken");
                    localStorage.removeItem("token");
                    localStorage.removeItem("Authorization");
                }

                if (!started.current) {
                    started.current = true;
                    try {
                        await fetch("/api/playe/start", {
                            headers: {
                                ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                            },
                        });
                    } catch (e) {
                        console.warn("player/start failed:", e);
                    }
                }
            } catch (e) {
                console.error("Failed to write token to localStorage:", e);
            } finally {
                setReady(true);
            }
        })();
    }, [accessToken]);

    if (!ready) return <p>Loading…</p>;

    const iframeSrc = encodeURI(
        "/Game-based Learning Corpu (For-Server-MDL) (08082025 1318)/index.html"
    );

    return (
        <div className="w-screen h-screen overflow-hidden">
            <iframe
                src={iframeSrc}
                className="w-full h-full border-0"
                allow="fullscreen; autoplay; encrypted-media; microphone; camera; clipboard-read; clipboard-write"
                referrerPolicy="no-referrer"
                title="Unity WebGL Fullscreen"
            />
        </div>
    );
}
