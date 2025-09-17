"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import CircularProgress from '@mui/material/CircularProgress';

export default function SSOPage() {
    const sp = useSearchParams();
    const router = useRouter();

    useEffect(() => {
        const token = sp.get("token");
        const eventTag = sp.get("event-tag");
        const elearnId = sp.get("elearning-id");
        const elearnType = sp.get("elearning-type");
        const rawCb = sp.get("callbackUrl") || "/";
        let callbackUrl = "/";
        try {
            const dec = decodeURIComponent(rawCb);
            callbackUrl = dec.startsWith("/") ? dec : "/";
        } catch { }

        if (!token) {
            router.replace("/login?error=missing_token");
            return;
        }

        // simpan param ke cookie (non-HttpOnly) → nanti dipindah ke localStorage di /simulation
        const setCookie = (k, v) => {
            if (!v) return;
            document.cookie = `${k}=${encodeURIComponent(v)}; path=/; samesite=lax${process.env.NODE_ENV === "production" ? "; secure" : ""
                }`;
        };
        setCookie("event-tag", eventTag);
        setCookie("elearning-id", elearnId);
        setCookie("elearning-type", elearnType);

        // login via NextAuth (Credentials provider 'sso')
        signIn("sso", { token, redirect: true, callbackUrl });
    }, [sp, router]);

    return <CircularProgress />;
}
