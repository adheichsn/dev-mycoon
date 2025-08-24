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
        return u.origin === window.location.origin
            ? u.pathname + u.search + u.hash
            : fallback;
    } catch {
        return fallback;
    }
}

// Fallback reader untuk kasus param "token" di-strip oleh WAF/proxy.
function readTokenFallback(sp) {
    // 1) query ?token=...
    let t = sp.get("token");
    // 2) query alternatif ?t=...
    if (!t) t = sp.get("t");
    // 3) hash #token=... (kalau suatu saat dipakai)
    if (!t && typeof window !== "undefined") {
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        t = hash.get("token") || hash.get("t");
    }
    // 4) last resort dari localStorage (kalau sudah pernah tersimpan)
    if (!t && typeof localStorage !== "undefined") {
        t =
            localStorage.getItem("token") ||
            localStorage.getItem("accessToken") ||
            localStorage.getItem("extToken");
    }
    return t || null;
}

export default function SsoPage() {
    const sp = useSearchParams();

    const token = readTokenFallback(sp);
    const eventTag = sp.get("event-tag");
    const elearnId = sp.get("elearning-id");
    const elearnType = sp.get("elearning-type");
    const callbackUrl = sanitizeCallbackUrl(sp.get("callbackUrl"));

    const called = useRef(false);

    async function trackPing() {
        // Backward-compat: hanya ping kalau param lama masih ada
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
                // Simpan token untuk Unity (beberapa key agar kompatibel)
                localStorage.setItem("token", token);
                localStorage.setItem("accessToken", token);
                localStorage.setItem("extToken", token);
                localStorage.setItem("Authorization", `Bearer ${token}`);

                // Simpan context lama hanya jika memang ada (boleh diabaikan setelah pakai attempt cookie)
                if (eventTag) localStorage.setItem("event-tag", eventTag);
                if (elearnId) localStorage.setItem("elearning-id", elearnId);
                if (elearnType) localStorage.setItem("elearning-type", elearnType);

                // Bersihkan query dari address bar (biar token gak nongol)
                try {
                    const cleanUrl = window.location.origin + "/sso";
                    window.history.replaceState({}, "", cleanUrl);
                } catch { }
            } catch { }

            // next-auth signIn (provider "sso" kamu)
            let res;
            try {
                res = await signIn("sso", {
                    token,
                    eventTag: eventTag || undefined,
                    elearnId: elearnId || undefined,
                    elearnType: elearnType || undefined,
                    redirect: false,
                    callbackUrl,
                });
            } catch (e) {
                window.location.replace(
                    "/pages/login?error=" + encodeURIComponent("sso_signin_failed")
                );
                return;
            }

            if (res?.error) {
                window.location.replace(
                    "/pages/login?error=" + encodeURIComponent(res.error)
                );
                return;
            }

            await trackPing();

            const target = res?.url || callbackUrl || "/simulation";
            window.location.replace(target);
        })();
    }, [token, eventTag, elearnId, elearnType, callbackUrl]);

    return <p>Mengarahkan…</p>;
}
