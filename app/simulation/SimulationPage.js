/* eslint-disable react-hooks/exhaustive-deps */
"use client";
import { useEffect, useState, useRef } from "react";

const FINISH_WORDS = new Set(["DONE", "END", "FINISH", "FINISHED", "COMPLETE", "COMPLETED"]);
const PROGRESS_WORDS = new Set(["TICK", "UPDATE", "PROGRESS", "STEP"]);
const SCORE_KEYS = ["score", "currentScore", "value"];
const MAX_KEYS = ["maxScore", "total", "max"];

function pick(obj, keys) {
    for (const k of keys) if (obj && obj[k] != null) return obj[k];
    return undefined;
}
function inferFromType(type) {
    if (!type || typeof type !== "string") return {};
    const parts = type.split(/[\s:_-]+/);
    const upper = parts.map((p) => String(p).toUpperCase());
    const action = upper[upper.length - 1];
    const stageRaw = upper.slice(0, -1).join("_");
    const finished = FINISH_WORDS.has(action);
    const isProgress = PROGRESS_WORDS.has(action);
    const stage = stageRaw ? stageRaw.toLowerCase() : undefined;
    return { stage, finished, isProgress, action };
}
function normalizeIncoming(data) {
    let stage = data.stage || data.Stage || data.scene || data.phase;
    let finished = data.finished ?? data.isFinished ?? data.done;
    const inf = inferFromType(data.type);
    if (!stage && inf.stage) stage = inf.stage;
    if (finished == null && (inf.finished || inf.isProgress)) finished = !!inf.finished;
    const score =
        data.score ?? pick(data, SCORE_KEYS) ?? (data.payload && pick(data.payload, SCORE_KEYS));
    const maxScore =
        data.maxScore ?? pick(data, MAX_KEYS) ?? (data.payload && pick(data.payload, MAX_KEYS));
    const payload = data.payload ?? data.data ?? data.details ?? data;
    return {
        stage,
        finished: !!finished,
        score: Number.isFinite(score) ? Number(score) : undefined,
        maxScore: Number.isFinite(maxScore) ? Number(maxScore) : undefined,
        payload,
    };
}
const stageAlias = (s) => {
    if (!s) return s;
    const x = String(s).toLowerCase();
    if (x.startsWith("simulation")) return "simulation";
    if (x.startsWith("pretest")) return "pretest";
    if (x.startsWith("posttest")) return "posttest";
    if (x === "all") return "all";
    return x;
};

export default function SimulationPage({
    accessToken,
    userId,
    email,
    eventTag,
    elearnId,
    elearnType,
    mydigilearnUserId,
}) {
    const [ready, setReady] = useState(false);
    const [player, setPlayer] = useState(null);
    const [authToken, setAuthToken] = useState(accessToken || null);
    const iframeRef = useRef(null);

    const write = (k, v) => {
        if (v !== undefined && v !== null && v !== "") {
            try {
                localStorage.setItem(k, String(v));
            } catch { }
        }
    };

    // Resolve token: props → cookie → query → localStorage
    useEffect(() => {
        let tok = accessToken || null;

        if (!tok) {
            try {
                const m = document.cookie.match(/(?:^|;\s*)access-token=([^;]+)/);
                if (m) tok = decodeURIComponent(m[1]); // ini bisa MDL token
            } catch { }
        }
        if (!tok) {
            try {
                const u = new URL(window.location.href);
                const qt = u.searchParams.get("token");
                if (qt) tok = qt;
            } catch { }
        }
        if (!tok) {
            try {
                const ls = localStorage.getItem("access_token");
                if (ls) tok = ls;
            } catch { }
        }

        setAuthToken(tok || null);

        write("access_token", tok || accessToken);
        write("user_id", userId);
        write("user_email", email);
        write("event-tag", eventTag);
        write("elearning-id", elearnId);
        write("elearning-type", elearnType);
        if (mydigilearnUserId) {
            write("mydigilearn-user-id", mydigilearnUserId);
            write("mydigilearn_user_id", mydigilearnUserId);
        }
        setReady(true);
    }, [accessToken, userId, email, eventTag, elearnId, elearnType, mydigilearnUserId]);

    // ensure session (dengan fallback exchange kalau 401)
    useEffect(() => {
        if (!ready) return;
        if (!authToken || !eventTag || !elearnId) return;

        (async () => {
            const url = `/api/event/ensure?event-tag=${encodeURIComponent(
                eventTag
            )}&elearning-id=${encodeURIComponent(elearnId)}&elearning-type=${encodeURIComponent(
                elearnType || ""
            )}&mydigilearn-user-id=${encodeURIComponent(mydigilearnUserId || "")}`;

            let tok = authToken;
            let res = await fetch(url, {
                method: "POST",
                headers: tok ? { Authorization: `Bearer ${tok}` } : {},
            });

            // kalau 401, kemungkinan tok = token MDL → tukar via /api/auth/sso-login
            if (res.status === 401) {
                const x = await fetch("/api/auth/sso-login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ token: tok }),
                });
                const j = await x.json().catch(() => ({}));
                if (x.ok && j?.data?.token) {
                    tok = j.data.token;
                    setAuthToken(tok);
                    try {
                        localStorage.setItem("access_token", tok);
                    } catch { }
                    res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${tok}` } });
                }
            }

            const data = await res.json().catch(() => ({}));
            if (data?.session) setPlayer(data.session);
        })();
    }, [ready, authToken, eventTag, elearnId, elearnType, mydigilearnUserId]);

    const sendStage = async ({ stage, score, maxScore, payload, finished }) => {
        const tok = authToken || localStorage.getItem("access_token");
        if (!player?.id || !tok) return;
        await fetch(`/api/event/stage`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
            body: JSON.stringify({ player_id: player.id, stage, score, maxScore, payload, finished: !!finished }),
        });
    };

    const completeAndReset = async () => {
        const tok = authToken || localStorage.getItem("access_token");
        if (!player?.id || !tok) return null;
        const res = await fetch(`/api/event/complete`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
            body: JSON.stringify({ player_id: player.id }),
        });
        const data = await res.json();
        if (data?.new_session) setPlayer(data.new_session);
        return data;
    };

    const tickTimer = useRef(null);
    const buffered = useRef(null);
    const sendStageDebounced = (data) => {
        buffered.current = data;
        if (tickTimer.current) return;
        tickTimer.current = setTimeout(async () => {
            const last = buffered.current;
            tickTimer.current = null;
            buffered.current = null;
            await sendStage(last);
        }, 700);
    };

    useEffect(() => {
        const handler = async (e) => {
            const d = e.data || {};
            const { stage, finished, score, maxScore, payload } = normalizeIncoming(d);
            if (!stage && !d.type) return;

            const stg = stageAlias(stage);

            if (stg === "all" || String(d.type || "").toUpperCase() === "ALL_DONE") {
                await completeAndReset();
                if (iframeRef.current?.contentWindow) {
                    iframeRef.current.contentWindow.postMessage({ type: "RESET_CONFIRMED" }, "*");
                }
                return;
            }

            if (!stg) return;

            const typeUp = String(d.type || "").toUpperCase();
            const isTick = typeUp.includes("TICK") || typeUp.includes("PROGRESS") || typeUp.includes("UPDATE");
            if (!finished && isTick) {
                return sendStageDebounced({ stage: stg, score, maxScore, payload, finished });
            }

            await sendStage({ stage: stg, score, maxScore, payload, finished });
        };

        window.addEventListener("message", handler);
        return () => window.removeEventListener("message", handler);
    }, [player, authToken]);

    const gamePath = encodeURI("/Game-based Learning Corpu (For-Server-MDL) (09022025 0849)/index.html");

    return (
        <div className="w-screen h-screen overflow-x-hidden overflow-y-hidden m-0 p-0 relative">
            {ready ? (
                <iframe
                    ref={iframeRef}
                    src={gamePath}
                    className="absolute top-0 left-0 w-full h-full border-none"
                    allow="fullscreen; autoplay; clipboard-read; clipboard-write; gamepad; xr-spatial-tracking"
                    allowFullScreen
                    title="Unity WebGL Fullscreen"
                />
            ) : (
                <div className="flex items-center justify-center w-full h-full">Loading…</div>
            )}
        </div>
    );
}
