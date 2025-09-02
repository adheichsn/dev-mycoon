"use client";
import { useEffect, useState } from "react";

export default function SimulationClient({ accessToken, initialContext }) {
    const [ready, setReady] = useState(false);

    // Simpan token & context utk Unity
    useEffect(() => {
        try {
            if (accessToken) {
                localStorage.setItem("accessToken", accessToken);
                localStorage.setItem("extToken", accessToken);
                localStorage.setItem("token", accessToken);
                localStorage.setItem("Authorization", `Bearer ${accessToken}`);

                const secure = window.location.protocol === "https:" ? "Secure; " : "";
                const opts = `Path=/; Max-Age=259200; ${secure}SameSite=Lax`;
                document.cookie = `elearn_token=${encodeURIComponent(accessToken)}; ${opts}`;

                const url = new URL(window.location.href);
                const sp = url.searchParams;
                const ctx = {
                    eventTag: initialContext?.eventTag ?? sp.get("event-tag"),
                    elearningId: initialContext?.elearningId ?? sp.get("elearning-id"),
                    elearningType: initialContext?.elearningType ?? sp.get("elearning-type"),
                    callbackUrl: initialContext?.callbackUrl ?? sp.get("callbackUrl") ?? "/simulation",
                };

                if (ctx.eventTag) {
                    localStorage.setItem("event-tag", ctx.eventTag);
                    document.cookie = `elearn_tag=${encodeURIComponent(ctx.eventTag)}; ${opts}`;
                }
                if (ctx.elearningId) {
                    localStorage.setItem("elearning-id", ctx.elearningId);
                    document.cookie = `elearn_id=${encodeURIComponent(ctx.elearningId)}; ${opts}`;
                }
                if (ctx.elearningType) {
                    localStorage.setItem("elearning-type", ctx.elearningType);
                    document.cookie = `elearn_type=${encodeURIComponent(ctx.elearningType)}; ${opts}`;
                }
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
    }, [accessToken, initialContext]);

    // Sekali: nitip konteks → bikin attempt + event login
    useEffect(() => {
        if (!ready || !accessToken) return;

        const sp = new URLSearchParams(window.location.search);
        const ctx = {
            eventTag: initialContext?.eventTag ?? localStorage.getItem("event-tag") ?? sp.get("event-tag"),
            elearningId: initialContext?.elearningId ?? localStorage.getItem("elearning-id") ?? sp.get("elearning-id"),
            elearningType: initialContext?.elearningType ?? localStorage.getItem("elearning-type") ?? sp.get("elearning-type"),
            callbackUrl: initialContext?.callbackUrl ?? sp.get("callbackUrl") ?? "/simulation",
        };

        const guardKey = `__elearn_ingested__${[
            ctx.eventTag ?? "0",
            ctx.elearningId ?? "0",
            ctx.elearningType ?? "0",
        ].join("|")}`;
        if (sessionStorage.getItem(guardKey) === "1") return;

        (async () => {
            try {
                const res = await fetch("/api/elearn/ingest", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${accessToken}`,
                    },
                    body: JSON.stringify({
                        mode: "start",
                        eventTag: ctx.eventTag,
                        elearningId: ctx.elearningId,
                        elearningType: ctx.elearningType,
                        callbackUrl: ctx.callbackUrl,
                    }),
                });
                const json = await res.json();
                if (res.ok && json?.attemptId) {
                    localStorage.setItem("elearn_attempt_id", String(json.attemptId));
                } else {
                    console.warn("ingest start failed:", json);
                }
                sessionStorage.setItem(guardKey, "1");
            } catch (e) {
                console.warn("ingest error:", e);
            }
        })();
    }, [ready, accessToken, initialContext]);

    if (!ready) return <p>Loading…</p>;

    return (
        <div className="w-screen h-screen overflow-hidden">
            <iframe
                src="/Game-based Learning Corpu (For-Server-MDL) (09022025 0849)/index.html"
                className="w-full h-full border-0"
                allow="fullscreen"
                title="Unity WebGL Fullscreen"
            />
        </div>
    );
}
