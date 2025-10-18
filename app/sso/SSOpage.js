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

        const token = sp.get("token"); // token unik
        const eventTag = getLast("event-tag", "event_tag");
        const elearningId = getLast("elearning-id", "elearning_id");
        const elearningType = getLast("elearning-type", "elearning_type");
        const rawCb = getLast("callbackUrl", "callback_url");

        // UID: terima kebab/snake, validasi karakter & panjang
        const rawUid = getLast("mydigilearn-user-id", "mydigilearn_user_id").trim();
        const mdlUid = /^[0-9a-zA-Z_-]{1,64}$/.test(rawUid) ? rawUid : "";

        let callbackUrl = "/simulation";
        try {
            const d = decodeURIComponent(rawCb || "");
            callbackUrl = d && d.startsWith("/") ? d : "/simulation";
        } catch { }

        if (!token) {
            router.replace("/pages/login?error=missing_token");
            return;
        }

        // simpan context (opsional)
        try {
            if (eventTag) localStorage.setItem("event-tag", eventTag);
            if (elearningId) localStorage.setItem("elearning-id", elearningId);
            if (elearningType) localStorage.setItem("elearning-type", elearningType);
        } catch { }

        // cookie utk dibaca server component
        const maxAgeSecs = 60 * 60 * 3;
        const isHttps = typeof location !== "undefined" && location.protocol === "https:";
        const host = typeof location !== "undefined" ? location.hostname : "";
        const IS_PROD_DOMAIN = host.endsWith(".mydigilearn.id");
        const domainAttr = IS_PROD_DOMAIN ? "; Domain=.mydigilearn.id" : "";
        const baseAttrs = [
            "Path=/",
            `Max-Age=${maxAgeSecs}`,
            "SameSite=Lax",
            isHttps ? "Secure" : "",
        ].filter(Boolean).join("; ");
        const setCookie = (k, v) => v && (document.cookie = `${k}=${encodeURIComponent(v)}; ${baseAttrs}${domainAttr}`);

        setCookie("event-tag", eventTag);
        setCookie("elearning-id", elearningId);
        setCookie("elearning-type", elearningType);
        setCookie("mydigilearn-user-id", mdlUid);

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
            .then((data) => {
                const internalToken = data.data.token;
                return signIn("sso", { token: internalToken, redirect: true, callbackUrl });
            })
            .catch((err) => {
                console.error("SSO exchange error:", err);
                router.replace("/pages/login?error=sso_failed");
            });
    }, [sp, router]);

    return <CircularProgress />;
}
