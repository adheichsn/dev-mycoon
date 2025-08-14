// app/sso/page.jsx
"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";

export default function SSOPage() {
    const sp = useSearchParams();
    const token = sp.get("token");

    const eventTag = sp.get("event-tag");
    const elearnId = sp.get("elearning-id");
    const elearnType = sp.get("elearning-type");

    useEffect(() => {
        if (!token) {
            window.location.href = "/login?error=missing_token";
            return;
        }

        const params = new URLSearchParams();
        if (eventTag) params.set("event-tag", eventTag);
        if (elearnId) params.set("elearning-id", elearnId);
        if (elearnType) params.set("elearning-type", elearnType);

        const callbackUrl = `/e-learning${params.toString() ? `?${params.toString()}` : ""}`;

        // Kirim token + param tambahan ke Credentials Provider
        signIn("credentials", {
            token,
            eventTag,
            elearnId,
            elearnType,
            redirect: true,
            callbackUrl,
        });
    }, [token, eventTag, elearnId, elearnType]);

    return <p>Mengarahkan…</p>;
}
