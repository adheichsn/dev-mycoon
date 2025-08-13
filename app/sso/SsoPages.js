"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";

export default function SsoPage() {
    const sp = useSearchParams();

    useEffect(() => {
        const token = sp.get("token");
        if (!token) {
            window.location.href = "/error?reason=missing_token";
            return;
        }

        const redirectUrl = "?" + sp.toString();

        signIn("sso", { token, redirectUrl, redirect: true });
    }, [sp]);

    return (
        <main style={{ padding: 24 }}>
            <p>Memproses SSO…</p>
        </main>
    );
}
