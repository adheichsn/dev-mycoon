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
    const [ctx, setCtx] = useState({
        eventTag: eventTag ?? null,
        elearnId: elearnId ?? null,
        elearnType: elearnType ?? null,
        mydigilearnUserId: mydigilearnUserId ?? null,
    });
    const [scoreInfo, setScoreInfo] = useState(null); // muncul hanya setelah push
    const iframeRef = useRef(null);

    const write = (k, v) => {
        if (v !== undefined && v !== null && v !== "") {
            try {
                localStorage.setItem(k, String(v));
            } catch { }
        }
    };

    // Resolve token + context: props → localStorage
    useEffect(() => {
        let tok = accessToken || null;
        try {
            tok = tok || localStorage.getItem("accessToken") || localStorage.getItem("access_token");
        } catch { }

        let eTag = ctx.eventTag;
        let eId = ctx.elearnId;
        let eType = ctx.elearnType;
        let mdl = ctx.mydigilearnUserId;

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
    }, [accessToken, userId, email]);

    // ensure / resume session
    useEffect(() => {
        if (!ready) return;
        if (!authToken || !ctx.eventTag || !ctx.elearnId) return;

        (async () => {
            // coba gunakan player id yang tersimpan
            const prevId = localStorage.getItem("activePlayerId");
            if (prevId) {
                // optional: kalau kamu punya endpoint /api/event/resume, bisa dipakai di sini
                // kalau tidak ada, biarkan ensure yang akan mengadopsi sesi orphan
            }

            const url = `/api/event/ensure?event-tag=${encodeURIComponent(
                ctx.eventTag
            )}&elearning-id=${encodeURIComponent(
                ctx.elearnId
            )}&elearning-type=${encodeURIComponent(
                ctx.elearnType || ""
            )}&mydigilearn-user-id=${encodeURIComponent(ctx.mydigilearnUserId || "")}`;

            const res = await fetch(url, {
                method: "POST",
                headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
            });
            const data = await res.json().catch(() => ({}));
            if (data?.session) {
                setPlayer(data.session);
                try {
                    localStorage.setItem("activePlayerId", String(data.session.id));
                } catch { }
            }
        })();
    }, [ready, authToken, ctx.eventTag, ctx.elearnId, ctx.elearnType, ctx.mydigilearnUserId]);

    const getTok = () =>
        authToken || (typeof window !== "undefined" && localStorage.getItem("accessToken"));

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
                // kirim context juga sebagai hint (server akan abaikan jika sudah ada)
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
                : (data?.error || "Gagal menyinkronkan skor ke MyDigiLearn."),
            time: new Date().toLocaleTimeString(),
        });
        if (data?.new_session) {
            setPlayer(data.new_session);
            try {
                localStorage.setItem("activePlayerId", String(data.new_session.id));
            } catch { }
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

    const gamePath = encodeURI(
        "/Game-based Learning Corpu (For-Server-MDL) (09022025 0849)/index.html"
    );
    const canRenderGame = ready && !!authToken;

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

            {/* ScoreSyncCard muncul hanya setelah push/complete */}
            <ScoreSyncCard info={scoreInfo} onClose={() => setScoreInfo(null)} />
        </div>
    );
}
