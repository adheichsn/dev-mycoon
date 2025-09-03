"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, useSession } from "next-auth/react";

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

export default function SsoClient() {
    const sp = useSearchParams();
    const { status } = useSession();
    const called = useRef(false);

    const token = sp.get("token");
    const eventTag = sp.get("event-tag") || null;
    const elearnId = sp.get("elearning-id") || null;
    const elearnType = sp.get("elearning-type") || null;
    const callbackUrl = sanitizeCallbackUrl(sp.get("callbackUrl"), "/simulation");

    useEffect(() => {
        // Kalau sudah authenticated (mis. user reload di /sso), arahkan ke /simulation
        if (status === "authenticated") {
            window.location.replace("/simulation");
            return;
        }
        if (status === "loading") return;

        (async () => {
            if (!token) {
                // sesuaikan dengan NextAuth pages.signIn kamu
                window.location.replace("/pages/login?error=missing_token");
                return;
            }
            if (called.current) return;
            called.current = true;

            // simpan context (kalau dipakai di area lain)
            try {
                localStorage.setItem("token", token);
                if (eventTag) localStorage.setItem("event-tag", eventTag);
                if (elearnId) localStorage.setItem("elearning-id", elearnId);
                if (elearnType) localStorage.setItem("elearning-type", elearnType);

                // cookie Lax
                const secureLax = window.location.protocol === "https:" ? "Secure; " : "";
                const optsLax = `Path=/; Max-Age=259200; ${secureLax}SameSite=Lax`; // 3 hari
                document.cookie = `elearn_token=${encodeURIComponent(token)}; ${optsLax}`;
                if (eventTag) document.cookie = `elearn_tag=${encodeURIComponent(eventTag)}; ${optsLax}`;
                if (elearnId) document.cookie = `elearn_id=${encodeURIComponent(elearnId)}; ${optsLax}`;
                if (elearnType) document.cookie = `elearn_type=${encodeURIComponent(elearnType)}; ${optsLax}`;

                // kalau running di iframe + HTTPS, set ulang SameSite=None
                const inIframe = window.self !== window.top;
                if (inIframe && window.location.protocol === "https:") {
                    const optsNone = `Path=/; Max-Age=259200; Secure; SameSite=None`;
                    document.cookie = `elearn_token=${encodeURIComponent(token)}; ${optsNone}`;
                    if (eventTag) document.cookie = `elearn_tag=${encodeURIComponent(eventTag)}; ${optsNone}`;
                    if (elearnId) document.cookie = `elearn_id=${encodeURIComponent(elearnId)}; ${optsNone}`;
                    if (elearnType) document.cookie = `elearn_type=${encodeURIComponent(elearnType)}; ${optsNone}`;
                }
            } catch { /* ignore */ }

            // Sign-in via provider "sso" (NextAuth)
            const res = await signIn("sso", {
                token,
                eventTag,
                elearnId,
                elearnType,
                redirect: false,     // biar kita kontrol redirect manual
                callbackUrl,         // default '/simulation'
            });

            if (res?.error) {
                window.location.replace("/pages/login?error=" + encodeURIComponent(res.error));
                return;
            }

            const target = res?.url || callbackUrl || "/simulation";
            window.location.replace(target);
        })();
    }, [status, token, eventTag, elearnId, elearnType, callbackUrl]);

    return <p>Mengarahkan…</p>;
}
