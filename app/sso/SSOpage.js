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

        const token = sp.get("token");
        const eventTag = sp.get("event-tag") || sp.get("event_tag") || "";
        const elearningId = sp.get("elearning-id") || sp.get("elearning_id") || "";
        const elearningType = sp.get("elearning-type") || sp.get("elearning_type") || "";
        const rawCb = sp.get("callbackUrl") || sp.get("callback_url") || "";

        // UID dari URL (kebab/snake)
        const mdlUid =
            sp.get("mydigilearn-user-id") ||
            sp.get("mydigilearn_user_id") ||
            "";

        let callbackUrl = "/simulation";
        try {
            const d = decodeURIComponent(rawCb || "");
            callbackUrl = d && d.startsWith("/") ? d : "/simulation";
        } catch { }

        if (!token) {
            router.replace("/pages/login?error=missing_token");
            return;
        }

        // simpan context ke localStorage (opsional)
        try {
            if (eventTag) localStorage.setItem("event-tag", eventTag);
            if (elearningId) localStorage.setItem("elearning-id", elearningId);
            if (elearningType) localStorage.setItem("elearning-type", elearningType);
            if (mdlUid) localStorage.setItem("mydigilearn-user-id", mdlUid);
        } catch { }

        // Cookies untuk server component / game — harus bisa dipakai di iframe
        const isHttps =
            typeof location !== "undefined" && location.protocol === "https:";
        const host = typeof location !== "undefined" ? location.hostname : "";
        const IS_PROD_DOMAIN = host.endsWith(".mydigilearn.id");
        const domainAttr = IS_PROD_DOMAIN ? "; Domain=.mydigilearn.id" : "";

        // Pakai SameSite=None; Secure kalau https → penting untuk iframe cross-site
        const baseAttrs = [
            "Path=/",
            `Max-Age=${60 * 60 * 3}`,
            isHttps ? "SameSite=None" : "SameSite=Lax",
            isHttps ? "Secure" : "",
        ]
            .filter(Boolean)
            .join("; ");
        const setCookie = (k, v) =>
            v && (document.cookie = `${k}=${encodeURIComponent(v)}; ${baseAttrs}${domainAttr}`);

        setCookie("event-tag", eventTag);
        setCookie("elearning-id", elearningId);
        setCookie("elearning-type", elearningType);
        setCookie("mydigilearn-user-id", mdlUid);

        // Tukar token MDL -> internal token (NextAuth)
        fetch("/api/auth/sso-login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, mydigilearn_user_id: mdlUid }),
        })
            .then((res) => res.json())
            .then((data) => {
                if (!data.success || !data.data?.token) throw new Error(data.message || "Gagal SSO");
                const internalToken = data.data.token;
                signIn("sso", { token: internalToken, redirect: true, callbackUrl });
            })
            .catch((err) => {
                console.error("SSO exchange error:", err);
                router.replace("/pages/login?error=sso_failed");
            });
    }, [sp, router]);

    return <CircularProgress />;
}
