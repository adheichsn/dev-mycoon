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

    const callbackUrl = sp.get("callbackUrl") || "/simulation";

    useEffect(() => {
        if (!token) {
            window.location.replace("/pages/login?error=missing_token");
            return;
        }

        // pakai provider "sso" (sesuai id CredentialsProvider di authOptions kamu)
        signIn("sso", {
            token,
            eventTag,
            elearnId,
            elearnType,
            redirect: true,
            callbackUrl,
        });
    }, [token, eventTag, elearnId, elearnType, callbackUrl]);

    return <p>Mengarahkan…</p>;
}
