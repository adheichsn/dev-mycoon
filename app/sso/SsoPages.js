"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";

function sanitizeCallbackUrl(raw, fallback = "/simulation") {
    try {
        if (!raw) return fallback;
        if (raw.startsWith("/")) return raw;
        const u = new URL(raw, window.location.origin);
        if (u.origin === window.location.origin) {
            return u.pathname + u.search + u.hash;
        }
        return fallback;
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

    useEffect(() => {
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
        } catch (e) {
            console.error("Failed writing to localStorage:", e);
        }

        signIn("sso", {
            token,
            eventTag,
            elearnId,
            elearnType,
            redirect: true,
            callbackUrl,
        });
    }, [token, eventTag, elearnId, elearnType, callbackUrl]);

    return <p>Mengarahkan…</p>;
}
