"use client";
import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";

export default function SsoPage() {
    const sp = useSearchParams();
    const token = sp.get("token");
    const eventTag = sp.get("event-tag");
    const elearnId = sp.get("elearning-id");
    const elearnType = sp.get("elearning-type");
    const callbackUrl = sp.get("callbackUrl") || "/simulation";

    // guard supaya tidak double-call di dev (StrictMode)
    const called = useRef(false);

    useEffect(() => {
        if (!token) {
            window.location.replace("/pages/login?error=missing_token"); // sesuaikan route login kamu
            return;
        }
        if (called.current) return;
        called.current = true;

        // provider id harus sama dengan yang di NextAuth: { id: "sso", ... }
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
