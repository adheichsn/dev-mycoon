"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import CircularProgress from "@mui/material/CircularProgress";

export default function SSOPage() {
    const sp = useSearchParams();
    const router = useRouter();
    const done = useRef(false);

    useEffect(() => {
        if (done.current) return;
        done.current = true;

        const getLast = (...keys) => {
            for (const k of keys) {
                const all = sp.getAll(k);
                if (all && all.length) return all[all.length - 1];
            }
            return "";
        };

        const token = sp.get("token");
        const eventTag = getLast("event-tag", "event_tag");
        const elearningId = getLast("elearning-id", "elearning_id");
        const elearningType = getLast("elearning-type", "elearning_type");
        const rawCb = getLast("callbackUrl", "callback_url");
        const rawUid = getLast("mydigilearn-user-id", "mydigilearn_user_id").trim();
        const mdlUid = /^[0-9a-zA-Z_-]{1,64}$/.test(rawUid) ? rawUid : "";

        let callbackUrl = "/simulation?embed=1"; // embed biar nggak minta session SSR
        try {
            const d = decodeURIComponent(rawCb || "");
            const u = d && d.startsWith("/") ? d : "/simulation?embed=1";
            callbackUrl = u.includes("embed=") ? u : `${u}${u.includes("?") ? "&" : "?"}embed=1`;
        } catch { }

        if (!token) {
            router.replace("/pages/login?error=missing_token");
            return;
        }

        // Simpan context ke localStorage supaya bisa dibaca di /simulation (client side)
        try {
            if (eventTag) localStorage.setItem("event-tag", eventTag);
            if (elearningId) localStorage.setItem("elearning-id", elearningId);
            if (elearningType) localStorage.setItem("elearning-type", elearningType);
            if (mdlUid) {
                localStorage.setItem("mydigilearn-user-id", mdlUid);
                localStorage.setItem("mydigilearn_user_id", mdlUid);
            }
        } catch { }

        // Tukar token MDL -> token internal NextAuth
        fetch("/api/auth/sso-login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            cache: "no-store",
            body: JSON.stringify({
                token,
                ...(mdlUid ? { mydigilearn_user_id: mdlUid } : {}),
            }),
        })
            .then(async (res) => {
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data?.success || !data?.data?.token) {
                    throw new Error(`${res.status} ${data?.message || "SSO exchange failed"}`);
                }
                return data;
            })
            .then(async (data) => {
                const internalToken = data.data.token;

                try {
                    localStorage.setItem("accessToken", internalToken);
                    localStorage.setItem("access_token", internalToken);
                } catch { }

                // Tetap login NextAuth, tapi redirect manual
                await signIn("sso", { token: internalToken, redirect: false });
                router.replace(callbackUrl);
            })
            .catch((err) => {
                console.error("SSO exchange error:", err);
                router.replace("/pages/login?error=sso_failed");
            });
    }, [sp, router]);

    return <CircularProgress />;
}
