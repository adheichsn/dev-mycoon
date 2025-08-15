/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    Container, Stack, Typography, Grid, CircularProgress, Box,
} from "@mui/material";
import ParticipantsFilters from "./ParticipantsFilters";
import SummaryCards from "./SummaryCards";
import ParticipantsTable from "./ParticipantsTable";

export default function ParticipantsView({ initialFilters }) {
    const router = useRouter();
    const searchParams = useSearchParams();

    const [filters, setFilters] = useState(initialFilters || {});
    const [loading, setLoading] = useState(true);
    const [rows, setRows] = useState([]);
    const [summary, setSummary] = useState({ byRole: [], byType: [], byTag: [] });

    // helper build qs
    const qs = useMemo(() => {
        const sp = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => {
            if (v != null && String(v).trim() !== "") sp.set(k, String(v).trim());
        });
        return sp.toString();
    }, [filters]);

    async function loadAll() {
        setLoading(true);
        const [res1, res2] = await Promise.all([
            fetch(`/api/admin/elearning/participants${qs ? `?${qs}` : ""}`, { cache: "no-store" }),
            fetch(`/api/admin/elearning/summary`, { cache: "no-store" }),
        ]);
        const [{ data }, s] = await Promise.all([res1.json(), res2.json()]);
        setRows(data || []);
        setSummary(s || { byRole: [], byType: [], byTag: [] });
        setLoading(false);
    }

    useEffect(() => { loadAll(); }, []);

    // keep URL in sync when filtering
    const applyFilters = (next) => {
        setFilters(next);
        const sp = new URLSearchParams();
        Object.entries(next).forEach(([k, v]) => {
            if (v) sp.set(k, v);
        });
        const url = `/dashboard/participants${sp.toString() ? `?${sp}` : ""}`;
        router.replace(url);
    };

    return (
        <Container maxWidth="2xl" sx={{ py: 4 }}>
            <Stack spacing={3}>
                <Typography variant="h5" fontWeight={700}>
                    Participants (Latest Context)
                </Typography>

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

                {!loading && rows.length === 0 && (
                    <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 6 }}>
                        No data
                    </Typography>
                )}
            </Stack>
        </Container>
    );
}
