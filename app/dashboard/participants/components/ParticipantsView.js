/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
    Container, Stack, Typography, Grid, CircularProgress, Box, Alert, Button,
} from "@mui/material";
import ParticipantsFilters from "./ParticipantsFilters";
import SummaryCards from "./SummaryCards";
import ParticipantsTable from "./ParticipantsTable";

export default function ParticipantsView({ initialFilters }) {
    const router = useRouter();

    const [filters, setFilters] = useState({
        baseOnly: true,
        agg: "latest",
        ...(initialFilters || {}),
    });
    const [loading, setLoading] = useState(true);
    const [rows, setRows] = useState([]);
    const [summary, setSummary] = useState({ byRole: [], byType: [], byTag: [] });
    const [errorMsg, setErrorMsg] = useState("");

    // build QS dari filters (konversi baseOnly -> "1")
    const qs = useMemo(() => {
        const sp = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => {
            if (v == null) return;
            if (k === "baseOnly") { if (v) sp.set("baseOnly", "1"); return; }
            const str = String(v).trim();
            if (str !== "") sp.set(k, str);
        });
        return sp.toString();
    }, [filters]);

    async function loadAll() {
        setLoading(true);
        setErrorMsg("");
        try {
            const listUrl = `/api/admin/elearning/participants-by-tag${qs ? `?${qs}` : ""}`;
            const sumUrl = `/api/admin/elearning/summary${qs ? `?${qs}` : ""}`;

            const [res1, res2] = await Promise.all([
                fetch(listUrl, { cache: "no-store" }),
                fetch(sumUrl, { cache: "no-store" }),
            ]);
            if (!res1.ok) throw new Error(`participants ${res1.status}`);
            if (!res2.ok) throw new Error(`summary ${res2.status}`);

            const [{ data }, s] = await Promise.all([res1.json(), res2.json()]);
            setRows(Array.isArray(data) ? data : []);
            setSummary(s || { byRole: [], byType: [], byTag: [] });
        } catch (e) {
            setErrorMsg(e?.message || "Load failed");
            setRows([]);
            setSummary({ byRole: [], byType: [], byTag: [] });
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => { loadAll(); }, []);     // first load
    useEffect(() => { loadAll(); }, [qs]);   // reload saat filter berubah

    // sinkron URL
    const applyFilters = (next) => {
        setFilters(next);
        const sp = new URLSearchParams();
        Object.entries(next).forEach(([k, v]) => {
            if (v == null) return;
            if (k === "baseOnly") { if (v) sp.set("baseOnly", "1"); return; }
            if (String(v).trim() !== "") sp.set(k, String(v).trim());
        });
        // pastikan path sesuai struktur kamu:
        const url = `/admin/elearning/participants${sp.toString() ? `?${sp}` : ""}`;
        router.replace(url);
    };

    return (
        <Container maxWidth="2xl" sx={{ py: 4 }}>
            <Stack spacing={3}>
                <Typography variant="h5" fontWeight={700}>Participants</Typography>

                {errorMsg && <Alert severity="error">{errorMsg}</Alert>}

                <Grid container spacing={2}>
                    <Grid item xs={12} md={4}>
                        <SummaryCards title="By External Role" items={summary.byRole} />
                    </Grid>
                    <Grid item xs={12} md={4}>
                        <SummaryCards title="By Elearning Type" items={summary.byType} />
                    </Grid>
                    <Grid item xs={12} md={4}>
                        <SummaryCards title="Top Event Tag" items={summary.byTag} />
                    </Grid>
                </Grid>

                <ParticipantsFilters
                    value={filters}
                    onChange={applyFilters}
                    onSubmit={loadAll}
                />

                {loading ? (
                    <Box display="flex" alignItems="center" justifyContent="center" py={8}>
                        <CircularProgress />
                    </Box>
                ) : (
                    <ParticipantsTable rows={rows} />
                )}

                {!loading && rows.length === 0 && !errorMsg && (
                    <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 6 }}>
                        No data
                    </Typography>
                )}
            </Stack>
        </Container>
    );
}
