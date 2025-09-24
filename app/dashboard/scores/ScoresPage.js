"use client";

import { useEffect, useMemo, useState } from "react";
import {
    Box, Stack, TextField, Select, MenuItem, Button, Typography,
    IconButton, Tooltip, Paper
} from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import DownloadIcon from "@mui/icons-material/Download";
import { DataGrid } from "@mui/x-data-grid";
import { useSearchParams, useRouter, usePathname } from "next/navigation";

// helper qs
const qs = (o) =>
    "?" +
    Object.entries(o)
        .filter(([, v]) => v !== null && v !== undefined && String(v) !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join("&");

export default function ScoresPage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();

    const [q, setQ] = useState(searchParams.get("q") || "");
    const [userId, setUserId] = useState(searchParams.get("userId") || "");
    const [eventTag, setEventTag] = useState(searchParams.get("eventTag") || "");
    const [elearningId, setElearningId] = useState(searchParams.get("elearningId") || "");
    const [elearningType, setElearningType] = useState(searchParams.get("elearningType") || "");
    const [page, setPage] = useState(Number(searchParams.get("page")) || 0);
    const [pageSize, setPageSize] = useState(Number(searchParams.get("pageSize")) || 20);

    const [rows, setRows] = useState([]);
    const [rowCount, setRowCount] = useState(0);
    const [loading, setLoading] = useState(true);

    // sync URL
    useEffect(() => {
        const query = qs({
            q, userId, eventTag, elearningId, elearningType,
            page, pageSize
        });
        router.replace(`${pathname}${query}`);
    }, [q, userId, eventTag, elearningId, elearningType, page, pageSize, pathname, router]);

    // fetch data
    useEffect(() => {
        const controller = new AbortController();
        const load = async () => {
            setLoading(true);
            try {
                const url = `/api/scores${qs({
                    q, userId, eventTag, elearningId, elearningType,
                    page: page + 1, pageSize
                })}`;
                const res = await fetch(url, { cache: "no-store", signal: controller.signal });
                if (!res.ok) throw new Error(await res.text());
                const json = await res.json();
                const mapped = (json.data || []).map((r) => ({
                    id: `${r.userId}__${r.eventTag}__${r.elearningId}__${r.elearningType || ""}`,
                    ...r,
                }));
                setRows(mapped);
                setRowCount(json.total || 0);
            } catch (e) {
                if (e.name !== "AbortError") {
                    console.error(e);
                    setRows([]);
                    setRowCount(0);
                }
            } finally {
                setLoading(false);
            }
        };
        load();
        return () => controller.abort();
    }, [q, userId, eventTag, elearningId, elearningType, page, pageSize]);

    const columns = useMemo(() => [
        {
            field: "user", headerName: "User", flex: 1.2, minWidth: 220,
            renderCell: (p) => (
                <Box>
                    <Typography fontWeight={600}>{p.row.userName || `User #${p.row.userId}`}</Typography>
                    <Typography variant="body2" color="text.secondary">{p.row.userEmail}</Typography>
                </Box>
            )
        },
        { field: "eventTag", headerName: "Event Tag", flex: 0.9, minWidth: 160 },
        { field: "elearningId", headerName: "Elearning ID", width: 140 },
        { field: "elearningType", headerName: "Elearning Type", width: 140 },
        { field: "lastScore", headerName: "Last", type: "number", width: 90, align: "right", headerAlign: "right" },
        { field: "attempts", headerName: "Att", type: "number", width: 80, align: "right", headerAlign: "right" },
        { field: "avgScore", headerName: "Avg", type: "number", width: 90, align: "right", headerAlign: "right" },
        { field: "minScore", headerName: "Min", type: "number", width: 90, align: "right", headerAlign: "right" },
        { field: "maxScore", headerName: "Max", type: "number", width: 90, align: "right", headerAlign: "right" },
        {
            field: "lastTimestamp", headerName: "Updated", flex: 0.9, minWidth: 170,
            valueFormatter: ({ value }) => value ? new Date(value).toLocaleString() : "-"
        },
        {
            field: "actions", headerName: "", width: 64,
            renderCell: (p) => (
                <Tooltip title="Raw JSON detail">
                    <IconButton
                        size="small"
                        href={`/api/scores/${encodeURIComponent(p.row.userId)}?eventTag=${encodeURIComponent(p.row.eventTag)}&elearningId=${encodeURIComponent(p.row.elearningId)}${p.row.elearningType ? `&elearningType=${encodeURIComponent(p.row.elearningType)}` : ""}`}
                        target="_blank"
                        rel="noreferrer"
                    >
                        <OpenInNewIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
            )
        },
    ], []);

    // export CSV
    const exportCsv = () => {
        const header = [
            "User ID", "Name", "Email", "Event Tag", "Elearning ID", "Elearning Type",
            "Last Score", "Attempts", "Avg", "Min", "Max", "Last Timestamp"
        ];
        const lines = [
            header.join(","),
            ...rows.map((r) => [
                r.userId, r.userName, r.userEmail, r.eventTag, r.elearningId,
                r.elearningType || "", r.lastScore, r.attempts, r.avgScore, r.minScore, r.maxScore, r.lastTimestamp
            ].join(","))
        ];
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `scores_${Date.now()}_${q}_${eventTag}_${elearningId}_${elearningType}_${userId}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    };

    const resetFilters = () => {
        setQ(""); setUserId(""); setEventTag(""); setElearningId(""); setElearningType("");
        setPage(0); setPageSize(20);
        router.replace(pathname);
    };

    return (
        <Box p={2} component={Paper} elevation={0}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={2}>
                <Typography variant="h6" fontWeight={700}>Scores Per Tag</Typography>
                <Stack direction="row" spacing={1}>
                    <Button onClick={exportCsv} startIcon={<DownloadIcon />}>Export CSV</Button>
                    <Button onClick={resetFilters} startIcon={<RestartAltIcon />}>Reset</Button>
                </Stack>
            </Stack>

            <Stack direction={{ xs: "column", md: "row" }} spacing={1} mb={1}>
                <TextField size="small" label="Search name/email/tag/elearning" value={q}
                    onChange={(e) => { setPage(0); setQ(e.target.value); }} fullWidth />
                <TextField size="small" label="Filter by User ID" value={userId}
                    onChange={(e) => { setPage(0); setUserId(e.target.value); }} sx={{ width: { xs: "100%", md: 180 } }} />
                <TextField size="small" label="Event Tag" value={eventTag}
                    onChange={(e) => { setPage(0); setEventTag(e.target.value); }} sx={{ width: { xs: "100%", md: 200 } }} />
                <TextField size="small" label="Elearning ID" value={elearningId}
                    onChange={(e) => { setPage(0); setElearningId(e.target.value); }} sx={{ width: { xs: "100%", md: 160 } }} />
                <TextField size="small" label="Elearning Type" value={elearningType}
                    onChange={(e) => { setPage(0); setElearningType(e.target.value); }} sx={{ width: { xs: "100%", md: 160 } }} />
                <Select size="small" value={pageSize} onChange={(e) => { setPage(0); setPageSize(Number(e.target.value)); }} sx={{ width: 140 }}>
                    {[10, 20, 50, 100].map((n) => <MenuItem key={n} value={n}>{n} / page</MenuItem>)}
                </Select>
            </Stack>

            <div style={{ width: "100%", height: `calc(100vh - 250px)` }}>
                <DataGrid
                    rows={rows}
                    columns={columns}
                    loading={loading}
                    pagination
                    paginationMode="server"
                    rowCount={rowCount}
                    page={page}
                    onPageChange={(p) => setPage(p)}
                    pageSizeOptions={[10, 20, 50, 100]}
                    pageSize={pageSize}
                    onPageSizeChange={(n) => { setPage(0); setPageSize(n); }}
                    disableColumnFilter
                    disableColumnMenu
                    sortingMode="client"
                />
            </div>
        </Box>
    );
}
