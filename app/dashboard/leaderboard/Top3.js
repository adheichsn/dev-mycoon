"use client";

import { useEffect, useMemo, useState } from "react";
import {
    Button, Box, Paper, Grid, Stack, Typography, Divider,
    CircularProgress, Alert, Avatar, Chip
} from "@mui/material";

const ID_NUMBER = new Intl.NumberFormat("id-ID");
const ID_DATETIME = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });

const STAGES = [
    { key: "all", label: "All Stage" },
    { key: "prospecting_and_profiling", label: "Prospecting & Profiling" },
    { key: "rapport", label: "Rapport" },
    { key: "probing", label: "Probing" },
    { key: "solution", label: "Solution" },
    { key: "objection_and_closing", label: "Objection & Closing" },
];

const ALL_KEY = "all";
const PER_STAGE = STAGES.filter(s => s.key !== ALL_KEY);

function RankAvatar({ rank }) {
    const emoji = rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉";
    return <Avatar sx={{ width: 40, height: 40, fontSize: 22 }}>{emoji}</Avatar>;
}

function StageTop3({ stageKey, stageLabel, rows, loading, error }) {
    return (
        <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                <Typography variant="h6">{stageLabel}</Typography>
                <Chip size="small" label={rows?.length ? `Top ${Math.min(3, rows.length)}` : "Top 3"} />
            </Stack>
            <Divider sx={{ mb: 2 }} />

            {loading ? (
                <Box sx={{ py: 4, display: "flex", justifyContent: "center" }}>
                    <CircularProgress size={22} />
                </Box>
            ) : error ? (
                <Alert severity="error">{error}</Alert>
            ) : !rows || rows.length === 0 ? (
                <Typography variant="body2" color="text.secondary">Belum ada data.</Typography>
            ) : (
                <Stack spacing={1.5}>
                    {rows.slice(0, 3).map((row, idx) => (
                        <Paper key={`${stageKey}-${row.userId ?? idx}`} sx={{ p: 1.5 }}>
                            <Stack direction="row" spacing={1.5} alignItems="center">
                                <RankAvatar rank={idx + 1} />
                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                    <Typography variant="subtitle1" noWrap title={row.name}>{row.name}</Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        First played: {row.firstPlayAt ? ID_DATETIME.format(new Date(row.firstPlayAt)) : "-"}
                                    </Typography>
                                </Box>
                                <Box sx={{ textAlign: "right" }}>
                                    <Typography variant="subtitle2" color="text.secondary">Score</Typography>
                                    <Typography variant="h6">{ID_NUMBER.format(row.totalScore || 0)}</Typography>
                                </Box>
                            </Stack>
                        </Paper>
                    ))}
                </Stack>
            )}
        </Paper>
    );
}

/** Props: timeRange = "day" | "week" | "month" | "all" (default: "all") */
export default function Top3({ timeRange = "all" }) {
    const [stageData, setStageData] = useState(
        Object.fromEntries(STAGES.map(s => [s.key, { rows: [], loading: false, error: "" }]))
    );

    const qsBase = useMemo(() => {
        const p = new URLSearchParams({ timeRange, _t: String(Date.now()) });
        return p.toString();
    }, [timeRange]);

    useEffect(() => {
        let cancelled = false;

        async function fetchStage(stageKey) {
            setStageData(prev => ({ ...prev, [stageKey]: { ...prev[stageKey], loading: true, error: "" } }));
            try {
                const res = await fetch(`/api/leaderboard?${qsBase}&stage=${encodeURIComponent(stageKey)}`, { cache: "no-store" });
                const data = await res.json();
                if (!res.ok) throw new Error(data?.error || "Gagal memuat leaderboard");
                if (!cancelled) {
                    setStageData(prev => ({ ...prev, [stageKey]: { rows: Array.isArray(data) ? data : [], loading: false, error: "" } }));
                }
            } catch (e) {
                if (!cancelled) {
                    setStageData(prev => ({ ...prev, [stageKey]: { rows: [], loading: false, error: e.message || "Error" } }));
                }
            }
        }

        // fetch semua stage (termasuk all)
        STAGES.forEach(s => fetchStage(s.key));
        return () => { cancelled = true; };
    }, [qsBase]);

    return (
        <>
            <Box sx={{ mb: 3 }}>
                {/* ALL STAGE di atas */}
                <Typography variant="h5" sx={{ mb: 1 }}>Top 3 — All Stage</Typography>
                <StageTop3
                    stageKey={ALL_KEY}
                    stageLabel={STAGES.find(s => s.key === ALL_KEY)?.label ?? "All Stage"}
                    rows={stageData[ALL_KEY]?.rows || []}
                    loading={stageData[ALL_KEY]?.loading}
                    error={stageData[ALL_KEY]?.error} />

                {/* Per stage di bawah */}
                <Box sx={{ mt: 3 }}>
                    <Typography variant="h5" sx={{ mb: 1 }}>Top 3 — Per Stage</Typography>
                    <Grid container spacing={2}>
                        {PER_STAGE.map(({ key, label }) => (
                            <Grid item xs={12} md={6} key={key}>
                                <StageTop3
                                    stageKey={key}
                                    stageLabel={label}
                                    rows={stageData[key]?.rows || []}
                                    loading={stageData[key]?.loading}
                                    error={stageData[key]?.error} />
                            </Grid>
                        ))}
                    </Grid>
                </Box>
            </Box>
            <Button
                variant="contained"
                className="mt-5"
                onClick={() =>
                    window.open(
                        `/top3-display?timeRange=${encodeURIComponent(timeRange || "all")}`,
                        "_blank",
                        "noopener,noreferrer"
                    )
                }
            >
                Animasi Top 3
            </Button>

        </>
    );
}
