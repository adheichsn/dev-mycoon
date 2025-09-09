"use client";

import { useEffect, useMemo, useState } from "react";
import { Box, Paper, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/system";
import { useSearchParams } from "next/navigation";

const ID_NUMBER = new Intl.NumberFormat("id-ID");
const STAGES = [
    { key: "all", label: "All Stage" },
    { key: "prospecting_and_profiling", label: "Prospecting & Profiling" },
    { key: "rapport", label: "Rapport" },
    { key: "probing", label: "Probing" },
    { key: "solution", label: "Solution" },
    { key: "objection_and_closing", label: "Objection & Closing" },
];

const fadeInUp = keyframes`
  from { opacity: 0; transform: translateY(12px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
`;

export default function Top3DisplayPage() {
    const search = useSearchParams();
    const timeRange = (search.get("timeRange") || "all").toLowerCase();

    const [stageData, setStageData] = useState(
        Object.fromEntries(STAGES.map(s => [s.key, { rows: [], loading: false }]))
    );
    const [idx, setIdx] = useState(0); // slide index

    const qsBase = useMemo(() => {
        const p = new URLSearchParams({ timeRange, _t: String(Date.now()) });
        return p.toString();
    }, [timeRange]);

    useEffect(() => {
        let cancelled = false;

        async function fetchStage(stageKey) {
            try {
                const res = await fetch(`/api/leaderboard?${qsBase}&stage=${encodeURIComponent(stageKey)}`, { cache: "no-store" });
                const data = await res.json();
                if (!res.ok) throw new Error(data?.error || "Fetch error");
                if (!cancelled) {
                    setStageData(prev => ({ ...prev, [stageKey]: { rows: Array.isArray(data) ? data : [], loading: false } }));
                }
            } catch {
                if (!cancelled) setStageData(prev => ({ ...prev, [stageKey]: { rows: [], loading: false } }));
            }
        }

        // load awal semua stage
        STAGES.forEach(s => fetchStage(s.key));

        // rotasi slide tiap 5 detik
        const rot = setInterval(() => setIdx(i => (i + 1) % STAGES.length), 5000);

        // refresh data tiap 30 detik
        const repoll = setInterval(() => STAGES.forEach(s => fetchStage(s.key)), 30000);

        return () => { cancelled = true; clearInterval(rot); clearInterval(repoll); };
    }, [qsBase]);

    const active = STAGES[idx];
    const rows = stageData[active.key]?.rows?.slice(0, 3) || [];

    return (
        <Box
            sx={{
                height: "100vh",
                p: 4,
                bgcolor: "background.default",
                display: "flex",
                flexDirection: "column",
                gap: 2,
            }}
        >
            <Typography variant="h3" align="center" sx={{ fontWeight: 700 }}>
                Top 3 Leaderboard
            </Typography>
            <Typography variant="h5" align="center" sx={{ opacity: 0.75 }}>
                {active.label}
            </Typography>

            <Box key={active.key} sx={{ animation: `${fadeInUp} 500ms ease` }}>
                <Stack spacing={2} sx={{ maxWidth: 1000, mx: "auto", width: "100%" }}>
                    {rows.length === 0 ? (
                        <Typography align="center" sx={{ mt: 6, opacity: 0.6 }}>
                            Belum ada data…
                        </Typography>
                    ) : (
                        rows.map((r, i) => (
                            <Paper
                                key={r.userId ?? i}
                                sx={{
                                    p: 3,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                }}
                                elevation={3}
                            >
                                <Typography variant="h3" sx={{ minWidth: 80 }}>
                                    {i === 0 ? "🥇" : i === 1 ? "🥈" : "🥉"}
                                </Typography>
                                <Typography variant="h4" noWrap sx={{ flex: 1, px: 2 }}>
                                    {r.name}
                                </Typography>
                                <Typography variant="h4">{ID_NUMBER.format(r.totalScore || 0)}</Typography>
                            </Paper>
                        ))
                    )}
                </Stack>
            </Box>

            <Typography variant="caption" align="center" sx={{ mt: "auto", opacity: 0.5 }}>
                Auto-rotate setiap 5 detik • Tekan F11 untuk full screen
            </Typography>
        </Box>
    );
}
