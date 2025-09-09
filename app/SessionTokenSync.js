"use client";
import { useEffect } from "react";
import { useSession } from "next-auth/react";

export default function SessionTokenSync() {
    const { data: session, status } = useSession();

    useEffect(() => {
        if (typeof window === "undefined") return;

        if (status === "authenticated") {
            const token = session?.user?.token || "";
            localStorage.setItem("accessToken", token);
        } else if (status === "unauthenticated") {
            localStorage.removeItem("accessToken");
        }
    }, [status, session]);

    return null;
}
