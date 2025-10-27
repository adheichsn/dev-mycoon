/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useEffect, useState, useRef } from "react";
import ScoreSyncCard from "./ScoreSyncCard";

const FINISH_WORDS = new Set([
    "DONE",
    "END",
    "FINISH",
    "FINISHED",
    "COMPLETE",
    "COMPLETED",
]);
const PROGRESS_WORDS = new Set([
    "TICK",
    "UPDATE",
    "PROGRESS",
    "STEP",
]);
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

// normalisasi event message dari Unity iframe → bentuk { stage, finished, score, maxScore, payload }
function normalizeIncoming(data) {
    let stage = data.stage || data.Stage || data.scene || data.phase;
    let finished = data.finished ?? data.isFinished ?? data.done;

    const inf = inferFromType(data.type);
    if (!stage && inf.stage) stage = inf.stage;
    if (finished == null && (inf.finished || inf.isProgress))
        finished = !!inf.finished;

    const score =
        data.score ??
        pick(data, SCORE_KEYS) ??
        (data.payload && pick(data.payload, SCORE_KEYS));
    const maxScore =
        data.maxScore ??
        pick(data, MAX_KEYS) ??
        (data.payload && pick(data.payload, MAX_KEYS));
    const payload =
        data.payload ?? data.data ?? data.details ?? data;

    return {
        stage,
        finished: !!finished,
        score: Number.isFinite(score) ? Number(score) : undefined,
        maxScore: Number.isFinite(maxScore)
            ? Number(maxScore)
            : undefined,
        payload,
    };
}

// map nama stage kasar dari game → nama stage yang dipakai backend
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
    accessToken, // bisa null, nanti fallback ke localStorage
    userId,
    email,
    eventTag,
    elearnId,
    elearnType,
    mydigilearnUserId,
}) {
    // apakah context/token sudah disiapkan
    const [ready, setReady] = useState(false);

    // data session "players" dari backend
    const [player, setPlayer] = useState(null);

    // auth token internal (dari SSO -> /api/auth/sso-login)
    const [authToken, setAuthToken] = useState(accessToken || null);

    // context MDL
    const [ctx, setCtx] = useState({
        eventTag: eventTag ?? null,
        elearnId: elearnId ?? null,
        elearnType: elearnType ?? null,
        mydigilearnUserId: mydigilearnUserId ?? null,
    });

    // status sinkronisasi skor (dari /api/event/status)
    // {
    //   player_id,
    //   status,
    //   lastScore,
    //   pushed,
    //   pushedAt,
    //   pushResponse,
    //   context: { event_tag, elearning_id, elearning_type }
    // }
    const [syncStatus, setSyncStatus] = useState(null);

    // apakah panel status aktif
    const [cardOpen, setCardOpen] = useState(true);

    // apakah panel status lagi di-minimize (bubble mode)
    // default: true ⇒ pas awal user cuma lihat bubble "Lihat status skor"
    const [minimized, setMinimized] = useState(true);

    // ref ke iframe Unity
    const iframeRef = useRef(null);

    // helper kecil buat nulis localStorage dengan aman
    const write = (k, v) => {
        if (v !== undefined && v !== null && v !== "") {
            try {
                localStorage.setItem(k, String(v));
            } catch {
                /* ignore */
            }
        }
    };

    // dapetin token auth yang paling update
    const getTok = () =>
        authToken ||
        (typeof window !== "undefined" &&
            localStorage.getItem("accessToken"));

    // ambil status sinkronisasi score dari backend supaya bisa ditampilin di card/bubble
    async function refreshSyncStatus(currentPlayerId) {
        const tok = getTok();
        if (!currentPlayerId || !tok) return;

        try {
            const qs = new URLSearchParams({
                player_id: String(currentPlayerId),
            });
            const res = await fetch(`/api/event/status?${qs}`, {
                headers: { Authorization: `Bearer ${tok}` },
                cache: "no-store",
            });

            const json = await res.json().catch(() => ({}));
            if (json?.ok && json.data) {
                setSyncStatus(json.data);

                // tandai bahwa status available, tapi JANGAN buka card gede otomatis.
                // jadi defaultnya tetap bubble.
                setCardOpen(true);
                setMinimized(true);
            }
        } catch (err) {
            console.error("refreshSyncStatus error:", err);
        }
    }

    // manual retry: dorong score lagi ke MDL pakai /api/event/complete
    async function retrySend() {
        const tok = getTok();
        if (!player?.id || !tok) return;

        const oldPlayerId = player.id;

        const res = await fetch(`/api/event/complete`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${tok}`,
            },
            body: JSON.stringify({ player_id: oldPlayerId }),
        });

        const json = await res.json().catch(() => ({}));

        // server bikin attempt baru → update player state kita
        if (json?.new_session) {
            setPlayer(json.new_session);
        }

        // refresh status push utk session yang barusan kita complete
        await refreshSyncStatus(oldPlayerId);

        // abis retry kita balik ke mode bubble supaya gak ganggu gameplay
        setCardOpen(true);
        setMinimized(true);
    }

    /**
     * STEP 1:
     * Resolve token dan context:
     * - props (SSR) → fallback URL (?token=...) → fallback localStorage
     * lalu simpan lagi ke localStorage agar persist
     */
    useEffect(() => {
        let tok = accessToken || null;

        // coba ambil token dari URL (?token=xxx)
        if (!tok) {
            try {
                const u = new URL(window.location.href);
                const qt = u.searchParams.get("token");
                if (qt) tok = qt;
            } catch {
                /* ignore */
            }
        }

        // fallback localStorage
        if (!tok) {
            try {
                tok =
                    localStorage.getItem("accessToken") ||
                    localStorage.getItem("access_token");
            } catch {
                /* ignore */
            }
        }

        // context dari props/URL/localStorage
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
        } catch {
            /* ignore */
        }

        setAuthToken(tok || null);
        setCtx({
            eventTag: eTag,
            elearnId: eId,
            elearnType: eType,
            mydigilearnUserId: mdl,
        });

        // persist lagi ke localStorage biar konsisten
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

    /**
     * STEP 2:
     * Ensure session player:
     * - POST /api/event/ensure?event-tag=...&elearning-id=...&...
     * - kalau 401 → tukar token via /api/auth/sso-login
     * - simpan session player
     * - panggil refreshSyncStatus(player.id)
     */
    useEffect(() => {
        if (!ready) return;
        if (!authToken || !ctx.eventTag || !ctx.elearnId) return;

        (async () => {
            const url = `/api/event/ensure?event-tag=${encodeURIComponent(
                ctx.eventTag
            )}&elearning-id=${encodeURIComponent(
                ctx.elearnId
            )}&elearning-type=${encodeURIComponent(
                ctx.elearnType || ""
            )}&mydigilearn-user-id=${encodeURIComponent(
                ctx.mydigilearnUserId || ""
            )}`;

            let tok = authToken;
            let res = await fetch(url, {
                method: "POST",
                headers: tok ? { Authorization: `Bearer ${tok}` } : {},
            });

            // auth token kedaluwarsa? tukar ulang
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
                        localStorage.setItem("accessToken", tok);
                    } catch {
                        /* ignore */
                    }

                    res = await fetch(url, {
                        method: "POST",
                        headers: { Authorization: `Bearer ${tok}` },
                    });
                }
            }

            const data = await res.json().catch(() => ({}));

            if (data?.session) {
                setPlayer(data.session);
                // load sync status utk sesi ini
                await refreshSyncStatus(data.session.id);
            }
        })();
    }, [
        ready,
        authToken,
        ctx.eventTag,
        ctx.elearnId,
        ctx.elearnType,
        ctx.mydigilearnUserId,
    ]);

    /**
     * Kirim progres stage ke backend (/api/event/stage).
     * Kalau "finished", backend bisa langsung nyoba push score ke MDL,
     * jadi habis itu kita refresh status card.
     */
    const sendStage = async ({
        stage,
        score,
        maxScore,
        payload,
        finished,
    }) => {
        const tok = getTok();
        if (!player?.id || !tok) return;

        await fetch(`/api/event/stage`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${tok}`,
            },
            body: JSON.stringify({
                player_id: player.id,
                stage,
                score,
                maxScore,
                payload,
                finished: !!finished,
            }),
        });

        if (finished) {
            await refreshSyncStatus(player.id);
        }
    };

    /**
     * ALL_DONE → game selesai total (bukan cuma satu stage).
     * Kita panggil /api/event/complete buat:
     * - mark completed
     * - push score fallback
     * - bikin attempt baru
     * Setelah itu kita refresh status sync pakai player lama.
     */
    const completeAndReset = async () => {
        const tok = getTok();
        if (!player?.id || !tok) return null;

        const finishedPlayerId = player.id;

        const res = await fetch(`/api/event/complete`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${tok}`,
            },
            body: JSON.stringify({ player_id: finishedPlayerId }),
        });

        const data = await res.json().catch(() => ({}));

        if (data?.new_session) {
            setPlayer(data.new_session);
        }

        await refreshSyncStatus(finishedPlayerId);

        return data;
    };

    /**
     * Debounce spam update dari game (progress tick),
     * supaya kita gak nyerang /api/event/stage tiap frame.
     */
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

    /**
     * Listener postMessage dari Unity iframe.
     * - stage progress (TICK / UPDATE / PROGRESS) → debounced
     * - stage finished → kirim langsung
     * - ALL_DONE → completeAndReset() dan reset game
     */
    useEffect(() => {
        const handler = async (e) => {
            const d = e.data || {};
            const {
                stage,
                finished,
                score,
                maxScore,
                payload,
            } = normalizeIncoming(d);
            if (!stage && !d.type) return;

            const stg = stageAlias(stage);

            // "ALL_DONE" berarti gameplay beres total
            if (
                stg === "all" ||
                String(d.type || "").toUpperCase() === "ALL_DONE"
            ) {
                await completeAndReset();

                // kirim sinyal balik supaya unity bisa reset
                if (iframeRef.current?.contentWindow) {
                    iframeRef.current.contentWindow.postMessage(
                        { type: "RESET_CONFIRMED" },
                        "*"
                    );
                }
                return;
            }

            if (!stg) return;

            const typeUp = String(d.type || "").toUpperCase();
            const isTick =
                typeUp.includes("TICK") ||
                typeUp.includes("PROGRESS") ||
                typeUp.includes("UPDATE");

            if (!finished && isTick) {
                return sendStageDebounced({
                    stage: stg,
                    score,
                    maxScore,
                    payload,
                    finished,
                });
            }

            await sendStage({
                stage: stg,
                score,
                maxScore,
                payload,
                finished,
            });
        };

        window.addEventListener("message", handler);
        return () => window.removeEventListener("message", handler);
    }, [player, authToken]);

    const gamePath = encodeURI(
        "/Game-based-learning-corpu (10252025 1441)/index.html"
    );

    // jangan render iframe sebelum token siap
    const canRenderGame = ready && !!authToken;

    return (
        <div className="w-screen h-screen overflow-x-hidden overflow-y-hidden m-0 p-0 relative">
            {canRenderGame ? (
                <>
                    <iframe
                        ref={iframeRef}
                        src={gamePath}
                        className="absolute top-0 left-0 w-full h-full border-none"
                        allow="fullscreen; autoplay; clipboard-read; clipboard-write; gamepad; xr-spatial-tracking"
                        allowFullScreen
                        title="Unity WebGL Fullscreen"
                    />

                    {/* CARD BESAR (detail status sinkronisasi skor) */}
                    {syncStatus && cardOpen && !minimized && (
                        <ScoreSyncCard
                            lastScore={syncStatus.lastScore}
                            pushed={syncStatus.pushed}
                            pushedAt={syncStatus.pushedAt}
                            pushResponse={syncStatus.pushResponse}
                            onRetry={retrySend}
                            onClose={() => {
                                // klik X → jadi bubble kecil
                                setMinimized(true);
                            }}
                        />
                    )}

                    {/* BUBBLE KECIL di pojok kanan bawah */}
                    {syncStatus && minimized && (
                        <button
                            onClick={() => {
                                // klik bubble → buka card besar
                                setMinimized(false);
                                setCardOpen(true);
                            }}
                            style={{
                                position: "absolute",
                                right: 16,
                                bottom: 16,
                                zIndex: 1000,
                                background: "#1976d2",
                                color: "#fff",
                                borderRadius: "8px",
                                border: "none",
                                fontSize: "12px",
                                fontWeight: 600,
                                padding: "8px 12px",
                                boxShadow:
                                    "0 8px 24px rgba(0,0,0,0.18), 0 2px 4px rgba(0,0,0,0.12)",
                                cursor: "pointer",
                            }}
                        >
                            Lihat status skor
                        </button>
                    )}
                </>
            ) : (
                <div className="flex items-center justify-center w-full h-full">
                    Loading…
                </div>
            )}
        </div>
    );
}
