/* eslint-disable react-hooks/exhaustive-deps */
"use client";
import { useEffect, useState, useRef } from "react";
import {
    Dialog, DialogTitle, DialogContent, DialogActions,
    Button, Typography, Stack, Alert, CircularProgress, Paper
} from "@mui/material";

const FINISH_WORDS = new Set(["DONE", "END", "FINISH", "FINISHED", "COMPLETE", "COMPLETED"]);
const PROGRESS_WORDS = new Set(["TICK", "UPDATE", "PROGRESS", "STEP"]);
const SCORE_KEYS = ["score", "currentScore", "value"];
const MAX_KEYS = ["maxScore", "total", "max"];

/** =======================
 *  DETEKSI TERMINAL DINAMIS
 *  ======================= */
const DEFAULT_TERMINAL_RULES = {
    // kalau true → setelah stage terminal FINISH, kita complete session + reload game
    resetOnFinish: true,
    // kosongkan kalau mau ngandelin flag dari game / heuristik
    stages: [
        // contoh:
        // { type: "exact",  value: "closing" },
        // { type: "prefix", value: "simulation" },
        // { type: "regex",  value: "(final|result|summary)$" },
    ],
};

function loadTerminalRulesFromLS() {
    try {
        const raw = localStorage.getItem("terminal-rules");
        if (!raw) return DEFAULT_TERMINAL_RULES;
        const parsed = JSON.parse(raw);
        return {
            resetOnFinish: typeof parsed.resetOnFinish === "boolean" ? parsed.resetOnFinish : DEFAULT_TERMINAL_RULES.resetOnFinish,
            stages: Array.isArray(parsed.stages) ? parsed.stages : [],
        };
    } catch {
        return DEFAULT_TERMINAL_RULES;
    }
}

function isTerminalStage({ stage, data, rules }) {
    if (!stage) return false;

    // 1) Flag dari game
    const flag =
        data?.terminal ??
        data?.payload?.terminal ??
        data?.payload?.is_terminal ??
        null;
    if (flag === true) return true;

    // 2) Rules lokal
    const s = String(stage).toLowerCase();
    for (const r of rules?.stages || []) {
        const val = String(r.value || "").toLowerCase();
        if (!val) continue;
        if (r.type === "exact" && s === val) return true;
        if (r.type === "prefix" && s.startsWith(val)) return true;
        if (r.type === "regex") {
            try { if (new RegExp(r.value, "i").test(s)) return true; } catch { }
        }
    }

    // 3) Heuristik fallback
    if (/(final|ending|result|summary|finish|complete)$/.test(s)) return true;

    return false;
}

/** =======================
 *  UTIL PARSER EVENT
 *  ======================= */
function pick(obj, keys) { for (const k of keys) if (obj && obj[k] != null) return obj[k]; return undefined; }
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
    const score = data.score ?? pick(data, SCORE_KEYS) ?? (data.payload && pick(data.payload, SCORE_KEYS));
    const maxScore = data.maxScore ?? pick(data, MAX_KEYS) ?? (data.payload && pick(data.payload, MAX_KEYS));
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
    accessToken, // bisa null, kita ganti dari localStorage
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
    const [terminalRules, setTerminalRules] = useState(DEFAULT_TERMINAL_RULES);
    const iframeRef = useRef(null);

    // ===== UI dialog push =====
    const [pushDlg, setPushDlg] = useState({
        open: false,
        stage: null,
        score: null,
        maxScore: null,
        pushing: false,
        pushed: false,
        error: null,
    });
    // simpan skor terakhir yang valid dari event apapun (buat fallback)
    const lastScoreRef = useRef({ score: null, maxScore: null, stage: null });
    const resetLock = useRef(false); // cegah double reset

    const write = (k, v) => {
        if (v !== undefined && v !== null && v !== "") {
            try { localStorage.setItem(k, String(v)); } catch { }
        }
    };

    // Resolve token + context: props → query → localStorage
    useEffect(() => {
        let tok = accessToken || null;

        if (!tok) {
            try {
                const u = new URL(window.location.href);
                const qt = u.searchParams.get("token");
                if (qt) tok = qt;
            } catch { }
        }
        if (!tok) {
            try {
                tok = localStorage.getItem("accessToken") || localStorage.getItem("access_token");
            } catch { }
        }

        // Context dari localStorage jika props kosong
        let eTag = ctx.eventTag;
        let eId = ctx.elearnId;
        let eType = ctx.elearnType;
        let mdl = ctx.mydigilearnUserId;

        try {
            if (!eTag) eTag = localStorage.getItem("event-tag") || null;
            if (!eId) eId = localStorage.getItem("elearning-id") || null;
            if (!eType) eType = localStorage.getItem("elearning-type") || null;
            if (!mdl) mdl = localStorage.getItem("mydigilearn-user-id") || localStorage.getItem("mydigilearn_user_id") || null;
        } catch { }

        setAuthToken(tok || null);
        setCtx({ eventTag: eTag, elearnId: eId, elearnType: eType, mydigilearnUserId: mdl });

        // tulis kembali supaya konsisten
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

        // load aturan terminal dinamis
        try { setTerminalRules(loadTerminalRulesFromLS()); } catch { }

        setReady(true);
    }, [accessToken, userId, email]);

    // ensure session (kalau 401 → tukar lagi)
    useEffect(() => {
        if (!ready) return;
        if (!authToken || !ctx.eventTag || !ctx.elearnId) return;

        (async () => {
            const url = `/api/event/ensure?event-tag=${encodeURIComponent(
                ctx.eventTag
            )}&elearning-id=${encodeURIComponent(
                ctx.elearnId
            )}&elearning-type=${encodeURIComponent(ctx.elearnType || "")}&mydigilearn-user-id=${encodeURIComponent(
                ctx.mydigilearnUserId || ""
            )}`;

            let tok = authToken;
            let res = await fetch(url, {
                method: "POST",
                headers: tok ? { Authorization: `Bearer ${tok}` } : {},
            });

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
                    try { localStorage.setItem("accessToken", tok); } catch { }
                    res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${tok}` } });
                }
            }

            const data = await res.json().catch(() => ({}));
            if (data?.session) setPlayer(data.session);
        })();
    }, [ready, authToken, ctx.eventTag, ctx.elearnId, ctx.elearnType, ctx.mydigilearnUserId]);

    const getTok = () => authToken || (typeof window !== "undefined" && localStorage.getItem("accessToken"));

    const sendStage = async ({ stage, score, maxScore, payload, finished }) => {
        const tok = getTok();
        if (!player?.id || !tok) return;
        await fetch(`/api/event/stage`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok}` },
            body: JSON.stringify({ player_id: player.id, stage, score, maxScore, payload, finished: !!finished }),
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
        const data = await res.json();
        if (data?.new_session) setPlayer(data.new_session);
        return data;
    };

    // hard reload iframe (aman untuk Unity)
    const reloadGame = () => {
        if (iframeRef.current) {
            const src = iframeRef.current.src;
            iframeRef.current.src = src;
        }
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

    // FE push (retry) → /api/scores/push-self
    const pushScoreNow = async () => {
        try {
            setPushDlg((s) => ({ ...s, pushing: true, error: null }));
            const tok = getTok();
            const res = await fetch("/api/scores/push-self", {
                method: "POST",
                headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) },
                body: JSON.stringify({
                    eventTag: ctx.eventTag,
                    elearningId: ctx.elearnId,
                    elearningType: ctx.elearnType || "",
                    source: "best", // fallback ke computed/latest di server
                }),
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok || j?.ok === false) throw new Error(j?.message || "Push failed");
            setPushDlg((s) => ({ ...s, pushing: false, pushed: true }));
        } catch (e) {
            setPushDlg((s) => ({ ...s, pushing: false, error: String(e?.message || e).slice(0, 300) }));
        }
    };

    // Main handler postMessage
    useEffect(() => {
        const handler = async (e) => {
            const d = e.data || {};
            const { stage, finished, score, maxScore, payload } = normalizeIncoming(d);
            if (!stage && !d.type) return;

            const stg = stageAlias(stage);

            // catat skor valid terakhir
            if (Number.isFinite(score)) {
                lastScoreRef.current = { score: Number(score), maxScore: Number(maxScore || 0) || null, stage: stg || null };
            }

            // === ALL_DONE (jika game memang kirim) ===
            if (stg === "all" || String(d.type || "").toUpperCase() === "ALL_DONE") {
                await completeAndReset();
                // Reset pakai protokol game (konfirmasi) HANYA untuk ALL_DONE
                if (iframeRef.current?.contentWindow) {
                    iframeRef.current.contentWindow.postMessage({ type: "RESET_CONFIRMED" }, "*");
                }
                const ls = lastScoreRef.current;
                setPushDlg({
                    open: true,
                    stage: ls?.stage || "simulation",
                    score: Number.isFinite(ls?.score) ? Number(ls.score) : null,
                    maxScore: Number.isFinite(ls?.maxScore) ? Number(ls.maxScore) : null,
                    pushing: false,
                    pushed: false,
                    error: null,
                });
                return;
            }

            if (!stg) return;

            // progress tick → debounced
            const typeUp = String(d.type || "").toUpperCase();
            const isTick = typeUp.includes("TICK") || typeUp.includes("PROGRESS") || typeUp.includes("UPDATE");
            if (!finished && isTick) {
                return sendStageDebounced({ stage: stg, score, maxScore, payload, finished });
            }

            // === FINISH per-stage (non-pretest) ===
            const isPretest = stg === "pretest";
            if (finished && !isPretest) {
                // beberapa game kadang emit FINISH tanpa nilai → jangan anggap terminal
                if (!Number.isFinite(score)) {
                    await sendStage({ stage: stg, score, maxScore, payload, finished });
                    return;
                }

                // simpan ke server (ini juga update user_scores)
                await sendStage({ stage: stg, score, maxScore, payload, finished });

                // deteksi terminal secara dinamis
                const terminal = isTerminalStage({ stage: stg, data: d, rules: terminalRules });

                if (terminal && !resetLock.current) {
                    resetLock.current = true;
                    try {
                        setPushDlg({
                            open: true,
                            stage: stg,
                            score: Number(score),
                            maxScore: Number.isFinite(maxScore) ? Number(maxScore) : null,
                            pushing: false,
                            pushed: false,
                            error: null,
                        });

                        if (terminalRules.resetOnFinish) {
                            await completeAndReset(); // backend auto-push (best effort)
                            // jangan kirim RESET_CONFIRMED (bisa bikin Unity freeze), pakai reload aman
                            reloadGame();
                        }
                    } finally {
                        setTimeout(() => { resetLock.current = false; }, 1200);
                    }
                }
                return;
            }

            // default → kirim progres biasa
            await sendStage({ stage: stg, score, maxScore, payload, finished });
        };

        window.addEventListener("message", handler);
        return () => window.removeEventListener("message", handler);
    }, [player, authToken, terminalRules]);

    const gamePath = encodeURI("/Game-based Learning Corpu (For-Server-MDL) (09022025 0849)/index.html");

    // Jangan render game sebelum token siap
    const canRenderGame = ready && !!authToken;

    return (
        <div className="w-screen h-screen overflow-x-hidden overflow-y-hidden m-0 p-0 relative">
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

            {/* Overlay kecil penanda sesi aktif */}
            {!canRenderGame && (
                <Stack className="absolute top-4 right-4" component={Paper} elevation={2} p={2} sx={{ zIndex: 20 }}>
                    <Typography variant="body2">Preparing session…</Typography>
                </Stack>
            )}

            {/* Dialog Push to MDL */}
            <Dialog open={pushDlg.open} onClose={() => setPushDlg((s) => ({ ...s, open: false }))}>
                <DialogTitle>Stage finished 🎉</DialogTitle>
                <DialogContent>
                    <Stack spacing={1}>
                        <Typography variant="body2">
                            Stage: <b>{pushDlg.stage || "-"}</b>
                        </Typography>
                        <Typography variant="h6">
                            Score: {pushDlg.score != null ? pushDlg.score : "-"}
                            {pushDlg.maxScore ? <Typography component="span"> / {pushDlg.maxScore}</Typography> : null}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Event: <b>{ctx.eventTag}</b> · Elearning: <b>{ctx.elearnId}</b> {ctx.elearnType ? `(${ctx.elearnType})` : ""}
                        </Typography>
                        {pushDlg.error && <Alert severity="error">{pushDlg.error}</Alert>}
                        {pushDlg.pushed && <Alert severity="success">Score pushed to MDL ✅</Alert>}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setPushDlg((s) => ({ ...s, open: false }))} disabled={pushDlg.pushing}>
                        Close
                    </Button>
                    <Button
                        variant="contained"
                        onClick={pushScoreNow}
                        disabled={pushDlg.pushing || pushDlg.pushed || pushDlg.score == null}
                        startIcon={pushDlg.pushing ? <CircularProgress size={16} /> : null}
                    >
                        {pushDlg.pushed ? "Pushed" : "Push to MDL"}
                    </Button>
                </DialogActions>
            </Dialog>
        </div>
    );
}
