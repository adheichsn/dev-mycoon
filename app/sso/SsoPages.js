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

    useEffect(() => {
        (async () => {
            if (!token) {
                window.location.replace("/pages/login?error=missing_token");
                return;
            }
            if (called.current) return;
            called.current = true;

            // simpan ke localStorage + cookie (dibaca backend)
            try {
                localStorage.setItem("token", token);
                if (eventTag) localStorage.setItem("event-tag", eventTag);
                if (elearnId) localStorage.setItem("elearning-id", elearnId);
                if (elearnType) localStorage.setItem("elearning-type", elearnType);

                const secure = window.location.protocol === "https:" ? "Secure; " : "";
                const opts = `Path=/; Max-Age=259200; ${secure}SameSite=Lax`; // 3 hari
                document.cookie = `elearn_token=${encodeURIComponent(token)}; ${opts}`;
                if (eventTag) document.cookie = `elearn_tag=${encodeURIComponent(eventTag)}; ${opts}`;
                if (elearnId) document.cookie = `elearn_id=${encodeURIComponent(elearnId)}; ${opts}`;
                if (elearnType) document.cookie = `elearn_type=${encodeURIComponent(elearnType)}; ${opts}`;
            } catch { }

            // sign-in via next-auth provider "sso"
            const res = await signIn("sso", {
                token,
                eventTag,
                elearnId,
                elearnType,
                redirect: false,
                callbackUrl,
            });

            if (res?.error) {
                window.location.replace("/pages/login?error=" + encodeURIComponent(res.error));
                return;
            }

            const target = res?.url || callbackUrl || "/simulation";
            window.location.replace(target);
        })();
    }, [token, eventTag, elearnId, elearnType, callbackUrl]);

    return <p>Mengarahkan…</p>;
}
