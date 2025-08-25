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

                // cookie token (3 hari) untuk fallback di fetch same-origin
                const secure = location.protocol === "https:" ? "Secure; " : "";
                document.cookie = `elearn_token=${encodeURIComponent(accessToken)}; Path=/; Max-Age=259200; ${secure}SameSite=Lax`;
            } else {
                localStorage.removeItem("accessToken");
                localStorage.removeItem("extToken");
                localStorage.removeItem("token");
                localStorage.removeItem("Authorization");
                document.cookie = `elearn_token=; Path=/; Max-Age=0; SameSite=Lax`;
            }
        } catch (e) {
            console.error("Failed to write token to storage/cookie:", e);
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
