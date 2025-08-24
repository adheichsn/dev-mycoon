/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";

function sanitizeCallbackUrl(raw, fallback = "/simulation") {
    try {
        if (!raw) return fallback;
        if (raw.startsWith("/")) return raw;
        const u = new URL(raw, window.location.origin);
        return u.origin === window.location.origin ? (u.pathname + u.search + u.hash) : fallback;
    } catch {
        return fallback;
    }
}

export default function SsoPage() {
    const sp = useSearchParams();

    const token = sp.get("token");
    const eventTag = sp.get("event-tag");
    const elearnId = sp.get("elearning-id");
    const elearnType = sp.get("elearning-type");
    const callbackUrl = sanitizeCallbackUrl(sp.get("callbackUrl"));

    const called = useRef(false);

    async function trackPing() {
        if (!token || !eventTag) return;
        const qp = new URLSearchParams();
        qp.set("event-tag", eventTag);
        if (elearnId) qp.set("elearning-id", elearnId);
        if (elearnType) qp.set("elearning-type", elearnType);

        try {
            await fetch(`/api/admin/elearning/track?${qp.toString()}`, {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
            });
        } catch {
            // silent
        }
    }

    useEffect(() => {
        (async () => {
            if (!token) {
                window.location.replace("/pages/login?error=missing_token");
                return;
            }
            if (called.current) return;
            called.current = true;

            try {
                localStorage.setItem("token", token);

                if (eventTag) localStorage.setItem("event-tag", eventTag);
                if (elearnId) localStorage.setItem("elearning-id", elearnId);
                if (elearnType) localStorage.setItem("elearning-type", elearnType);

                try {
                    const cleanUrl = window.location.origin + "/sso";
                    window.history.replaceState({}, "", cleanUrl);
                } catch { }
            } catch { }

            // next-auth signIn (provider "sso" kamu); event param dikirim hanya kalau ada
            const res = await signIn("sso", {
                token,
                eventTag: eventTag || undefined,
                elearnId: elearnId || undefined,
                elearnType: elearnType || undefined,
                redirect: false,
                callbackUrl,
            });

            if (res?.error) {
                window.location.replace("/pages/login?error=" + encodeURIComponent(res.error));
                return;
            }

            await trackPing();

            const target = res?.url || callbackUrl || "/simulation";
            window.location.replace(target);
        })();
    }, [token, eventTag, elearnId, elearnType, callbackUrl]);

    return <p>Mengarahkan…</p>;
}
