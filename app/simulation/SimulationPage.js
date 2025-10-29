/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useEffect, useRef, useState } from "react";
import ScoreSyncCard from "./ScoreSyncCard";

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

// ambil token dari localStorage (dipakai Unity)
const getTokenFromLS = () => {
    try {
        return (
            localStorage.getItem("mycoon_token") ||
            localStorage.getItem("accessToken") ||
            localStorage.getItem("access_token") ||
            null
        );
    } catch {
        return null;
    }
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
    const [tokenReady, setTokenReady] = useState(false);

    const [ctx, setCtx] = useState({
        eventTag: eventTag ?? null,
        elearnId: elearnId ?? null,
        elearnType: elearnType ?? null,
        mydigilearnUserId: mydigilearnUserId ?? null,
    });
    const [scoreInfo, setScoreInfo] = useState(null);
    const iframeRef = useRef(null);

    // NEW: cegah /ensure dipanggil ganda
    const ensureOnceRef = useRef(false);

    const write = (k, v) => {
        if (v !== undefined && v !== null && v !== "") {
            try {
                localStorage.setItem(k, String(v));
            } catch { }
        }
    };

    // seed token & context dari props / localStorage
    useEffect(() => {
        let tok = accessToken || null;
        try {
            tok =
                tok ||
                localStorage.getItem("mycoon_token") ||
                localStorage.getItem("accessToken") ||
                localStorage.getItem("access_token");
        } catch { }

        let eTag = eventTag ?? null;
        let eId = elearnId ?? null;
        let eType = elearnType ?? null;
        let mdl = mydigilearnUserId ?? null;

        try {
            if (!eTag) eTag = localStorage.getItem("event-tag") || null;
            if (!eId) eId = localStorage.getItem("elearning-id") || null;
            if (!eType) eType = localStorage.getItem("elearning-type") || null;
            if (!mdl)
                mdl =
                    localStorage.getItem("mydigilearn-user-id") ||
                    localStorage.getItem("mydigilearn_user_id") ||
                    null;
        } catch { }

        setAuthToken(tok || null);
        setCtx({ eventTag: eTag, elearnId: eId, elearnType: eType, mydigilearnUserId: mdl });

        write("accessToken", tok || accessToken);
        write("user_id", userId);
        write("user_email", email);
        write("event-tag", eTag);
        write("elearning-id", eId);
        write("elearning-type", eType);
        if (mdl) {
            write("mydigilearn-user-id", mdl);
            write("mydigilearn_user_id", mdl);
        }
        setReady(true);
    }, [accessToken, userId, email, eventTag, elearnId, elearnType, mydigilearnUserId]);

    // tunggu token dari Unity sebelum panggil /ensure
    useEffect(() => {
        if (!ready) return;
        const first = authToken || getTokenFromLS();
        if (first) {
            setAuthToken(first);
            setTokenReady(true);
            return;
        }
        let tries = 0;
        const iv = setInterval(() => {
            const tok = getTokenFromLS();
            if (tok) {
                setAuthToken(tok);
                setTokenReady(true);
                clearInterval(iv);
            } else if (++tries > 20) {
                clearInterval(iv);
                setTokenReady(false);
            }
        }, 400);
        return () => clearInterval(iv);
    }, [ready, authToken]);

    const getTok = () => (typeof window !== "undefined" && getTokenFromLS()) || authToken;

    // ensure – hanya jalan ketika token & context siap, DAN hanya sekali
    useEffect(() => {
        if (!ready) return;
        if (!ctx.eventTag || !ctx.elearnId) return;
        if (!tokenReady) return;
        if (ensureOnceRef.current) return;         // ⬅️ kunci anti-ganda
        ensureOnceRef.current = true;

        (async () => {
            const tok = getTok();
            if (!tok) {
                ensureOnceRef.current = false;
                return;
            }

            const url =
                `/api/event/ensure?event-tag=${encodeURIComponent(ctx.eventTag)}` +
                `&elearning-id=${encodeURIComponent(ctx.elearnId)}` +
                `&elearning-type=${encodeURIComponent(ctx.elearnType || "")}` +
                `&mydigilearn-user-id=${encodeURIComponent(ctx.mydigilearnUserId || "")}`;

            const call = async () =>
                fetch(url, { method: "POST", headers: { Authorization: `Bearer ${tok}` } });

            let res = await call();
            if (!res.ok) {
                await new Promise((r) => setTimeout(r, 800));
                res = await call();
            }
            if (!res.ok) {
                const text = await res.text().catch(() => "");
                console.warn("ensure failed:", res.status, text);
                ensureOnceRef.current = false; // izinkan coba lagi nanti
                return;
            }

            const data = await res.json().catch(() => ({}));
            if (data?.session) {
                setPlayer(data.session);
                try {
                    localStorage.setItem("activePlayerId", String(data.session.id));
                } catch { }
            }
        })();
    }, [ready, tokenReady, ctx.eventTag, ctx.elearnId, ctx.elearnType, ctx.mydigilearnUserId]);

    const sendStage = async ({ stage, score, maxScore, payload, finished }) => {
        const tok = getTok();
        if (!player?.id || !tok) return;
        await fetch(`/api/event/stage`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
            body: JSON.stringify({
                player_id: player.id,
                stage,
                score,
                maxScore,
                payload,
                finished: !!finished,
                // hint context; server hanya isi bila masih kosong
                event_tag: ctx.eventTag,
                elearning_id: ctx.elearnId,
                elearning_type: ctx.elearnType,
            }),
        });
    };

    const completeAndReset = async () => {
        const tok = getTok();
        if (!player?.id || !tok) return null;
        const res = await fetch(`/api/event/complete`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
            body: JSON.stringify({ player_id: player.id }),
        });
        const data = await res.json().catch(() => ({}));
        setScoreInfo({
            ok: !!data?.pushed,
            message: data?.pushed
                ? "Skor berhasil disinkronkan ke MyDigiLearn!"
                : data?.error || "Gagal menyinkronkan skor ke MyDigiLearn.",
            time: new Date().toLocaleTimeString(),
        });
        if (data?.new_session) {
            setPlayer(data.new_session);
            try {
                localStorage.setItem("activePlayerId", String(data.new_session.id));
            } catch { }
            // reset agar /ensure untuk sesi baru bisa jalan lagi
            ensureOnceRef.current = false;
        }
        return data;
    };

    // Debounce tick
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

    // Listener message dari game
    useEffect(() => {
        const handler = async (e) => {
            const d = e.data || {};
            const { stage, finished, score, maxScore, payload } = normalizeIncoming(d);
            if (!stage && !d.type) return;

            const stg = stageAlias(stage);
            if (!stg) return;

            if (stg === "all" || String(d.type || "").toUpperCase() === "ALL_DONE") {
                await completeAndReset();
                if (iframeRef.current?.contentWindow) {
                    iframeRef.current.contentWindow.postMessage({ type: "RESET_CONFIRMED" }, "*");
                }
                return;
            }

            const typeUp = String(d.type || "").toUpperCase();
            const isTick =
                typeUp.includes("TICK") || typeUp.includes("PROGRESS") || typeUp.includes("UPDATE");

            if (!finished && isTick) {
                return sendStageDebounced({ stage: stg, score, maxScore, payload, finished });
            }
            await sendStage({ stage: stg, score, maxScore, payload, finished });
        };

        window.addEventListener("message", handler);
        return () => window.removeEventListener("message", handler);
    }, [player, authToken, ctx.eventTag, ctx.elearnId, ctx.elearnType]);

    const gamePath = encodeURI("/(UAT)-Game-based-learning-corpu (10282025 1423)/index.html");
    const canRenderGame = ready && (tokenReady || !!authToken);

    return (
        <div className="w-screen h-screen overflow-hidden relative">
            {canRenderGame ? (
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
            <ScoreSyncCard info={scoreInfo} onClose={() => setScoreInfo(null)} />
        </div>
    );
}
