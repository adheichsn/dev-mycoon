"use client";
import { useEffect, useState } from "react";

export default function SimulationClient({ accessToken }) {
    const [ready, setReady] = useState(false);

    useEffect(() => {
        try {
            if (accessToken) {
                // tulis beberapa key supaya game gampang nyarinya
                localStorage.setItem("accessToken", accessToken);
                localStorage.setItem("extToken", accessToken);
                localStorage.setItem("token", accessToken);
                // kalau game butuh header gaya "Authorization"
                localStorage.setItem("Authorization", `Bearer ${accessToken}`);
            } else {
                localStorage.removeItem("accessToken");
                localStorage.removeItem("extToken");
                localStorage.removeItem("token");
                localStorage.removeItem("Authorization");
            }
        } catch (e) {
            console.error("Failed to write token to localStorage:", e);
        } finally {
            // pastikan token sudah ada sebelum iframe dimuat
            setReady(true);
        }
    }, [accessToken]);

    if (!ready) return <p>Loading…</p>;

    return (
        <div className="w-screen h-screen overflow-hidden">
            <iframe
                src="/Game-based Learning Corpu (For-Server-MDL) (08082025 1318)/index.html"
                className="w-full h-full border-0"
                allow="fullscreen"
                title="Unity WebGL Fullscreen"
            />
        </div>
    );
}
