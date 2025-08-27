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
                window.location.replace("/login?error=missing_token");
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

                // versi existing (tetap dipertahankan)
                const secureLax = window.location.protocol === "https:" ? "Secure; " : "";
                const optsLax = `Path=/; Max-Age=259200; ${secureLax}SameSite=Lax`; // 3 hari
                document.cookie = `elearn_token=${encodeURIComponent(token)}; ${optsLax}`;
                if (eventTag) document.cookie = `elearn_tag=${encodeURIComponent(eventTag)}; ${optsLax}`;
                if (elearnId) document.cookie = `elearn_id=${encodeURIComponent(elearnId)}; ${optsLax}`;
                if (elearnType) document.cookie = `elearn_type=${encodeURIComponent(elearnType)}; ${optsLax}`;

                // 🔧 TAMBAHAN: kalau sedang di iframe + HTTPS, set ulang cookie dengan SameSite=None
                const inIframe = window.self !== window.top;
                if (inIframe && window.location.protocol === "https:") {
                    const optsNone = `Path=/; Max-Age=259200; Secure; SameSite=None`;
                    document.cookie = `elearn_token=${encodeURIComponent(token)}; ${optsNone}`;
                    if (eventTag) document.cookie = `elearn_tag=${encodeURIComponent(eventTag)}; ${optsNone}`;
                    if (elearnId) document.cookie = `elearn_id=${encodeURIComponent(elearnId)}; ${optsNone}`;
                    if (elearnType) document.cookie = `elearn_type=${encodeURIComponent(elearnType)}; ${optsNone}`;
                }
            } catch { /* ignore */ }

            // sign-in via next-auth provider "sso"
            const res = await signIn("sso", {
                token,
                eventTag,
                elearnId,
                elearnType,
                redirect: false,
                callbackUrl,
            });

            // console.log("SSO signIn result:", res);

            if (res?.error) {
                window.location.replace("/login?error=" + encodeURIComponent(res.error));
                return;
            }

            const target = res?.url || callbackUrl || "/simulation";
            window.location.replace(target);
        })();
    }, [token, eventTag, elearnId, elearnType, callbackUrl]);

    return <p>Mengarahkan…</p>;
}
