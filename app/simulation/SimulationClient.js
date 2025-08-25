"use client";
import { useEffect, useState } from "react";

export default function SimulationClient({ accessToken }) {
    const [ready, setReady] = useState(false);

    useEffect(() => {
        try {
            if (accessToken) {
                localStorage.setItem("accessToken", accessToken);
                localStorage.setItem("extToken", accessToken);
                localStorage.setItem("token", accessToken);
                localStorage.setItem("Authorization", `Bearer ${accessToken}`);

                // pastikan cookie token + konteks tetap ada saat buka /simulation langsung
                const secure = window.location.protocol === "https:" ? "Secure; " : "";
                const opts = `Path=/; Max-Age=259200; ${secure}SameSite=Lax`;

                document.cookie = `elearn_token=${encodeURIComponent(accessToken)}; ${opts}`;

                const tag = localStorage.getItem("event-tag");
                const id = localStorage.getItem("elearning-id");
                const type = localStorage.getItem("elearning-type");
                if (tag) document.cookie = `elearn_tag=${encodeURIComponent(tag)}; ${opts}`;
                if (id) document.cookie = `elearn_id=${encodeURIComponent(id)}; ${opts}`;
                if (type) document.cookie = `elearn_type=${encodeURIComponent(type)}; ${opts}`;
            } else {
                localStorage.removeItem("accessToken");
                localStorage.removeItem("extToken");
                localStorage.removeItem("token");
                localStorage.removeItem("Authorization");
            }
        } catch (e) {
            console.error("Failed to write token/context to storage:", e);
        } finally {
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
