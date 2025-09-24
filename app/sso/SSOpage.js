"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import CircularProgress from "@mui/material/CircularProgress";

export default function SSOPage() {
    const sp = useSearchParams();
    const router = useRouter();

    useEffect(() => {
        const token = sp.get("token");
        const eventTag = sp.get("event-tag");
        const elearningId = sp.get("elearning-id");
        const elearningType = sp.get("elearning-type");
        const rawCb = sp.get("callbackUrl") || "/";
        const callbackUrl = (() => {
            try {
                const d = decodeURIComponent(rawCb);
                return d.startsWith("/") ? d : "/";
            } catch { return "/"; }
        })();

        if (!token) {
            router.replace("/pages/login?error=missing_token");
            return;
        }

        const maxAge = 60 * 60 * 3;
        const secure = location.protocol === "https:" ? "Secure; " : "";
        const set = (k, v) => {
            if (v == null) return;
            document.cookie = `${k}=${encodeURIComponent(v)}; Path=/; Max-Age=${maxAge}; ${secure}SameSite=Lax`;
        };

        set("event-tag", eventTag);
        set("elearning-id", elearningId);
        set("elearning-type", elearningType);
        set("callbackUrl", callbackUrl);

        // lanjut sign-in ke NextAuth provider "sso"
        signIn("sso", { token, redirect: true, callbackUrl });
    }, [sp, router]);

    return <CircularProgress />;
}
