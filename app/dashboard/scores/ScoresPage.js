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

// helper: querystring
const qs = (o) =>
    "?" +
    Object.entries(o)
        .filter(([, v]) => v !== null && v !== undefined && String(v) !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join("&");

export default function ScoresPage() {
    // filters / state
    const [q, setQ] = useState("");
    const [userId, setUserId] = useState("");
    const [eventTag, setEventTag] = useState("");
    const [page, setPage] = useState(0);          // DataGrid 0-based
    const [pageSize, setPageSize] = useState(20);
    const [rows, setRows] = useState([]);
    const [rowCount, setRowCount] = useState(0);
    const [loading, setLoading] = useState(true);

    // fetch
    useEffect(() => {
        const controller = new AbortController();
        const load = async () => {
            setLoading(true);
            try {
                const url = `/api/scores${qs({
                    q,
                    userId,
                    eventTag,
                    page: page + 1,       // API 1-based
                    pageSize
                })}`;
                const res = await fetch(url, { cache: "no-store", signal: controller.signal });
                if (!res.ok) throw new Error(await res.text());
                const json = await res.json();
                const mapped = (json.data || []).map((r) => ({
                    id: `${r.userId}__${r.eventTag}__${r.elearningId}`,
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
    }, [q, userId, eventTag, page, pageSize]);

    const columns = useMemo(
        () => [
            {
                field: "user",
                headerName: "User",
                flex: 1.2,
                minWidth: 220,
                sortable: false,
                renderCell: (p) => (
                    <Box>
                        <Typography fontWeight={600}>{p.row.userName || `User #${p.row.userId}`}</Typography>
                        <Typography variant="body2" color="text.secondary">
                            {p.row.userEmail}
                        </Typography>
                    </Box>
                ),
            },
            { field: "eventTag", headerName: "Event Tag", flex: 0.9, minWidth: 160, sortable: false },
            {
                field: "elearning",
                headerName: "Elearning",
                flex: 1,
                minWidth: 200,
                sortable: false,
                renderCell: (p) => (
                    <Box>
                        <Typography>{p.row.elearningType || "-"}</Typography>
                        <Typography variant="body2" color="text.secondary">ID: {p.row.elearningId}</Typography>
                    </Box>
                ),
            },
            {
                field: "lastScore",
                headerName: "Last",
                type: "number",
                width: 90,
                align: "right",
                headerAlign: "right",
                sortable: false,
                valueGetter: ({ value }) => (value == null ? null : Number(value)),
            },
            {
                field: "attempts",
                headerName: "Att",
                type: "number",
                width: 80,
                align: "right",
                headerAlign: "right",
                sortable: false,
            },
            {
                field: "avgScore",
                headerName: "Avg",
                type: "number",
                width: 90,
                align: "right",
                headerAlign: "right",
                sortable: false,
            },
            {
                field: "minScore",
                headerName: "Min",
                type: "number",
                width: 90,
                align: "right",
                headerAlign: "right",
                sortable: false,
            },
            {
                field: "maxScore",
                headerName: "Max",
                type: "number",
                width: 90,
                align: "right",
                headerAlign: "right",
                sortable: false,
            },
            {
                field: "lastTimestamp",
                headerName: "Updated",
                flex: 0.9,
                minWidth: 170,
                sortable: false,
                valueFormatter: ({ value }) => (value ? new Date(value).toLocaleString() : "-"),
            },
            {
                field: "actions",
                headerName: "",
                width: 64,
                sortable: false,
                filterable: false,
                renderCell: (p) => (
                    <Tooltip title="Raw JSON detail">
                        <IconButton
                            size="small"
                            href={`/api/scores/${encodeURIComponent(p.row.userId)}?eventTag=${encodeURIComponent(
                                p.row.eventTag
                            )}&elearningId=${encodeURIComponent(p.row.elearningId)}`}
                            target="_blank"
                            rel="noreferrer"
                        >
                            <OpenInNewIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                ),
            },
        ],
        []
    );

    const exportCsv = () => {
        const header = [
            "User ID", "Name", "Email",
            "Event Tag", "Elearning ID", "Elearning Type",
            "Last Score", "Attempts", "Avg", "Min", "Max", "Last Timestamp",
        ];
        const lines = [
            header.join(","),
            ...rows.map((r) =>
                [
                    r.userId,
                    csv(r.userName),
                    csv(r.userEmail),
                    csv(r.eventTag),
                    csv(r.elearningId),
                    csv(r.elearningType || ""),
                    num(r.lastScore),
                    num(r.attempts),
                    num(r.avgScore),
                    num(r.minScore),
                    num(r.maxScore),
                    csv(r.lastTimestamp || ""),
                ].join(",")
            ),
        ];
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `scores_${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    };

    const resetFilters = () => {
        setQ(""); setUserId(""); setEventTag("");
        setPage(0);
        setPageSize(20);
    };

    const rowHeight = 64;

    return (
        <Box p={2} component={Paper} elevation={0}>
            {/* Header */}
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={2}>
                <Typography variant="h6" fontWeight={700}>Scores Per Tag</Typography>
                <Stack direction="row" spacing={1}>
                    <Button onClick={exportCsv} startIcon={<DownloadIcon />}>Export CSV</Button>
                    <Button onClick={resetFilters} startIcon={<RestartAltIcon />}>Reset</Button>
                </Stack>
            </Stack>

            {/* Filters */}
            <Stack direction={{ xs: "column", md: "row" }} spacing={1} mb={1}>
                <TextField
                    size="small"
                    label="Search name/email/tag/elearning"
                    value={q}
                    onChange={(e) => { setPage(0); setQ(e.target.value); }}
                    fullWidth
                />
                <TextField
                    size="small"
                    label="Filter by User ID"
                    value={userId}
                    onChange={(e) => { setPage(0); setUserId(e.target.value); }}
                    sx={{ width: { xs: "100%", md: 220 } }}
                />
                <TextField
                    size="small"
                    label="Filter by Event Tag"
                    value={eventTag}
                    onChange={(e) => { setPage(0); setEventTag(e.target.value); }}
                    sx={{ width: { xs: "100%", md: 240 } }}
                />
                <Select
                    size="small"
                    value={pageSize}
                    onChange={(e) => { setPage(0); setPageSize(Number(e.target.value)); }}
                    sx={{ width: 140 }}
                >
                    {[10, 20, 50, 100].map((n) => (
                        <MenuItem key={n} value={n}>{n} / page</MenuItem>
                    ))}
                </Select>
            </Stack>

            {/* Table */}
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
                    getRowHeight={() => rowHeight}
                />
            </div>
        </Box>
    );
}

/* ---------- helpers ---------- */
function csv(v) {
    if (v == null) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function num(v) { return v == null ? "" : String(Number(v)); }
