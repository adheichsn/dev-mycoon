"use client";

import { useEffect, useMemo, useState } from "react";
import {
    Box,
    Stack,
    TextField,
    Select,
    MenuItem,
    Button,
    Typography,
    IconButton,
    Tooltip,
    Paper,
    Snackbar,
    Alert,
    Menu,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
} from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import DownloadIcon from "@mui/icons-material/Download";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import MoreVertIcon from "@mui/icons-material/MoreVert";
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
    // penting: default "" boleh, tapi backend jangan treat "" sebagai filter aktif
    const [elearningType, setElearningType] = useState(searchParams.get("elearningType") || "");

    // ✅ MUI X v6+ pakai paginationModel (fix utama)
    const [paginationModel, setPaginationModel] = useState({
        page: Number(searchParams.get("page")) || 0, // 0-based di UI
        pageSize: Number(searchParams.get("pageSize")) || 20,
    });

    const [rows, setRows] = useState([]);
    const [rowCount, setRowCount] = useState(0);
    const [loading, setLoading] = useState(true);

    // snackbar
    const [snack, setSnack] = useState({ open: false, msg: "", sev: "success" });

    // menu anchor per-row
    const [menuAnchor, setMenuAnchor] = useState(null);
    const [menuRow, setMenuRow] = useState(null);

    // dialog manual push
    const [manualOpen, setManualOpen] = useState(false);
    const [manualScore, setManualScore] = useState("");

    // sync URL
    useEffect(() => {
        const query = qs({
            q,
            userId,
            eventTag,
            elearningId,
            elearningType,
            page: paginationModel.page,
            pageSize: paginationModel.pageSize,
        });
        router.replace(`${pathname}${query}`);
    }, [q, userId, eventTag, elearningId, elearningType, paginationModel, pathname, router]);

    // fetch data
    useEffect(() => {
        const controller = new AbortController();

        const load = async () => {
            setLoading(true);
            try {
                // backend: 1-based page
                const url = `/api/scores${qs({
                    q,
                    userId,
                    eventTag,
                    elearningId,
                    elearningType,
                    page: paginationModel.page + 1,
                    pageSize: paginationModel.pageSize,
                })}`;

                const res = await fetch(url, { cache: "no-store", signal: controller.signal });
                if (!res.ok) throw new Error(await res.text());
                const json = await res.json();

                // ✅ id dibuat aman supaya tidak “ketimpa” kalau ada duplikat per halaman
                const mapped = (json.data || []).map((r, idx) => ({
                    id: `${r.userId}__${r.eventTag}__${r.elearningId}__${r.elearningType || ""}__p${paginationModel.page}__${idx}`,
                    ...r,
                }));

                setRows(mapped);
                setRowCount(Number(json.total || 0));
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
    }, [q, userId, eventTag, elearningId, elearningType, paginationModel]);

    // API call: push ke MDL
    const pushToMDL = async ({ row, source, score }) => {
        try {
            const payload = {
                userId: row.userId,
                eventTag: row.eventTag,
                elearningId: row.elearningId,
                elearningType: row.elearningType || "",
                source, // "best" | "latest" | "computed" | "manual"
            };
            if (source === "manual") payload.score = Number(score);

            const res = await fetch("/api/scores/push", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            const json = await res.json();
            if (!res.ok || json.ok === false) {
                throw new Error(
                    (json?.result && (json.result.data || json.result.status)) ||
                    json?.message ||
                    res.statusText
                );
            }

            setSnack({
                open: true,
                msg: `Pushed ${json.pushedScore} to MDL (source: ${json.source})`,
                sev: "success",
            });
        } catch (e) {
            setSnack({
                open: true,
                msg: `Push failed: ${String(e).slice(0, 300)}`,
                sev: "error",
            });
        }
    };

    const openMenu = (event, row) => {
        setMenuAnchor(event.currentTarget);
        setMenuRow(row);
    };
    const closeMenu = () => {
        setMenuAnchor(null);
        setMenuRow(null);
    };

    const closeManualDialog = () => setManualOpen(false);

    const confirmManualPush = async () => {
        const val = Number(manualScore);
        if (!Number.isFinite(val)) {
            setSnack({ open: true, msg: "Score harus angka.", sev: "warning" });
            return;
        }
        const row = menuRow;
        closeMenu();
        closeManualDialog();
        await pushToMDL({ row, source: "manual", score: val });
    };

    const columns = useMemo(
        () => [
            {
                field: "user",
                headerName: "User",
                flex: 1.2,
                minWidth: 220,
                renderCell: (p) => (
                    <Box>
                        <Typography fontWeight={600}>
                            {p.row.userName || `User #${p.row.userId}`}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            {p.row.userEmail}
                        </Typography>
                    </Box>
                ),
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
                field: "lastTimestamp",
                headerName: "Updated",
                flex: 0.9,
                minWidth: 170,
                valueFormatter: ({ value }) => (value ? new Date(value).toLocaleString() : "-"),
            },
            {
                field: "actions",
                headerName: "",
                width: 140,
                renderCell: (p) => (
                    <Stack direction="row" spacing={0.5}>
                        <Tooltip title="Raw JSON detail">
                            <IconButton
                                size="small"
                                href={`/api/scores/${encodeURIComponent(p.row.userId)}?eventTag=${encodeURIComponent(
                                    p.row.eventTag
                                )}&elearningId=${encodeURIComponent(p.row.elearningId)}${p.row.elearningType ? `&elearningType=${encodeURIComponent(p.row.elearningType)}` : ""
                                    }`}
                                target="_blank"
                                rel="noreferrer"
                            >
                                <OpenInNewIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="Push best score to MDL">
                            <IconButton size="small" onClick={() => pushToMDL({ row: p.row, source: "best" })}>
                                <CloudUploadIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="More push options">
                            <IconButton size="small" onClick={(e) => openMenu(e, p.row)}>
                                <MoreVertIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    </Stack>
                ),
            },
        ],
        []
    );

    // export CSV
    const exportCsv = () => {
        const header = [
            "User ID",
            "Name",
            "Email",
            "Event Tag",
            "Elearning ID",
            "Elearning Type",
            "Last Score",
            "Attempts",
            "Avg",
            "Min",
            "Max",
            "Last Timestamp",
        ];

        const lines = [
            header.join(","),
            ...rows.map((r) =>
                [
                    r.userId,
                    r.userName,
                    r.userEmail,
                    r.eventTag,
                    r.elearningId,
                    r.elearningType || "",
                    r.lastScore,
                    r.attempts,
                    r.avgScore,
                    r.minScore,
                    r.maxScore,
                    r.lastTimestamp,
                ].join(",")
            ),
        ];

        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `scores_${Date.now()}_${q}_${eventTag}_${elearningId}_${elearningType}_${userId}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    };

    const resetFilters = () => {
        setQ("");
        setUserId("");
        setEventTag("");
        setElearningId("");
        setElearningType("");
        setPaginationModel({ page: 0, pageSize: 20 });
        router.replace(pathname);
    };

    return (
        <Box p={2} component={Paper} elevation={0}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={2}>
                <Typography variant="h6" fontWeight={700}>
                    Scores Per Tag
                </Typography>
                <Stack direction="row" spacing={1}>
                    <Button onClick={exportCsv} startIcon={<DownloadIcon />}>
                        Export CSV
                    </Button>
                    <Button onClick={resetFilters} startIcon={<RestartAltIcon />}>
                        Reset
                    </Button>
                </Stack>
            </Stack>

            <Stack direction={{ xs: "column", md: "row" }} spacing={1} mb={1}>
                <TextField
                    size="small"
                    label="Search name/email/tag/elearning"
                    value={q}
                    onChange={(e) => {
                        setPaginationModel((m) => ({ ...m, page: 0 }));
                        setQ(e.target.value);
                    }}
                    fullWidth
                />
                <TextField
                    size="small"
                    label="Filter by User ID"
                    value={userId}
                    onChange={(e) => {
                        setPaginationModel((m) => ({ ...m, page: 0 }));
                        setUserId(e.target.value);
                    }}
                    sx={{ width: { xs: "100%", md: 180 } }}
                />
                <TextField
                    size="small"
                    label="Event Tag"
                    value={eventTag}
                    onChange={(e) => {
                        setPaginationModel((m) => ({ ...m, page: 0 }));
                        setEventTag(e.target.value);
                    }}
                    sx={{ width: { xs: "100%", md: 200 } }}
                />
                <TextField
                    size="small"
                    label="Elearning ID"
                    value={elearningId}
                    onChange={(e) => {
                        setPaginationModel((m) => ({ ...m, page: 0 }));
                        setElearningId(e.target.value);
                    }}
                    sx={{ width: { xs: "100%", md: 160 } }}
                />
                <TextField
                    size="small"
                    label="Elearning Type"
                    value={elearningType}
                    onChange={(e) => {
                        setPaginationModel((m) => ({ ...m, page: 0 }));
                        setElearningType(e.target.value);
                    }}
                    sx={{ width: { xs: "100%", md: 160 } }}
                />
                <Select
                    size="small"
                    value={paginationModel.pageSize}
                    onChange={(e) => {
                        const n = Number(e.target.value);
                        setPaginationModel({ page: 0, pageSize: n });
                    }}
                    sx={{ width: 140 }}
                >
                    {[10, 20, 50, 100].map((n) => (
                        <MenuItem key={n} value={n}>
                            {n} / page
                        </MenuItem>
                    ))}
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
                    paginationModel={paginationModel}
                    onPaginationModelChange={(model) =>
                        setPaginationModel((prev) => ({
                            page: model.pageSize !== prev.pageSize ? 0 : model.page,
                            pageSize: model.pageSize,
                        }))
                    }
                    pageSizeOptions={[10, 20, 50, 100]}
                    disableColumnFilter
                    disableColumnMenu
                    sortingMode="client"
                />
            </div>

            {/* More menu */}
            <Menu
                anchorEl={menuAnchor}
                open={Boolean(menuAnchor)}
                onClose={closeMenu}
                anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
            >
                <MenuItem
                    onClick={async () => {
                        const row = menuRow;
                        closeMenu();
                        await pushToMDL({ row, source: "latest" });
                    }}
                >
                    Push “Latest” score
                </MenuItem>

                <MenuItem
                    onClick={async () => {
                        const row = menuRow;
                        closeMenu();
                        await pushToMDL({ row, source: "computed" });
                    }}
                >
                    Push “Computed (sum components)”
                </MenuItem>

                <MenuItem
                    onClick={() => {
                        setManualScore("");
                        setManualOpen(true);
                    }}
                >
                    Push “Manual…”
                </MenuItem>
            </Menu>

            {/* Dialog manual score */}
            <Dialog open={manualOpen} onClose={closeManualDialog}>
                <DialogTitle>Push Manual Score</DialogTitle>
                <DialogContent>
                    <TextField
                        autoFocus
                        margin="dense"
                        label="Score"
                        type="number"
                        fullWidth
                        variant="outlined"
                        value={manualScore}
                        onChange={(e) => setManualScore(e.target.value)}
                    />
                    <Typography variant="body2" color="text.secondary" mt={1}>
                        Nilai ini akan dikirim ke MDL untuk kombinasi user/event/elearning yang dipilih.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={closeManualDialog}>Batal</Button>
                    <Button variant="contained" onClick={confirmManualPush}>
                        Push
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Snackbar */}
            <Snackbar
                open={snack.open}
                autoHideDuration={4000}
                onClose={() => setSnack((s) => ({ ...s, open: false }))}
                anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
            >
                <Alert
                    severity={snack.sev}
                    onClose={() => setSnack((s) => ({ ...s, open: false }))}
                    variant="filled"
                >
                    {snack.msg}
                </Alert>
            </Snackbar>
        </Box>
    );
}
