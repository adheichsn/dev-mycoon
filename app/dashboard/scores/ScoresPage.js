"use client";

import { useEffect, useState } from "react";
import {
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
    Paper, IconButton, CircularProgress, Typography, Box, Snackbar
} from "@mui/material";
import SyncIcon from "@mui/icons-material/Sync";

export default function ScoresPage() {
    const [rows, setRows] = useState([]);
    const [loadingId, setLoadingId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "" });

    // ambil data dari API /api/scores
    useEffect(() => {
        async function fetchScores() {
            try {
                const res = await fetch("/api/scores?page=1&pageSize=50");
                if (!res.ok) {
                    throw new Error("Failed to fetch scores");
                }
                const data = await res.json();
                setRows(data.data || []);
            } catch (err) {
                console.error("Fetch scores error:", err);
                setSnackbar({ open: true, message: "Error fetching scores, please try again.", severity: "error" });
            } finally {
                setLoading(false);
            }
        }
        fetchScores();
    }, []);

    // handler push ke MDL
    async function handlePush(playerId) {
        if (!playerId) {
            setSnackbar({ open: true, message: "⚠️ Missing playerId", severity: "warning" });
            return;
        }
        try {
            setLoadingId(playerId);
            const res = await fetch("/api/scores/push", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ playerId }),
            });

            const result = await res.json();

            if (res.ok) {
                setSnackbar({ open: true, message: `✅ Score pushed: ${result.message}`, severity: "success" });
            } else {
                setSnackbar({ open: true, message: `❌ Error: ${result.message}`, severity: "error" });
            }
        } catch (err) {
            console.error(err);
            setSnackbar({ open: true, message: "⚠️ Failed to push score", severity: "error" });
        } finally {
            setLoadingId(null);
        }
    }

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="300px">
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box>
            <Typography variant="h5" gutterBottom>
                Scores Per Tag
            </Typography>
            <TableContainer component={Paper}>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>User</TableCell>
                            <TableCell>Event Tag</TableCell>
                            <TableCell>Elearning ID</TableCell>
                            <TableCell>Elearning Type</TableCell>
                            <TableCell align="right">Last Score</TableCell>
                            <TableCell align="center">Action</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {rows.map((row, idx) => (
                            <TableRow key={idx}>
                                <TableCell>{row.userName} ({row.userEmail})</TableCell>
                                <TableCell>{row.eventTag || "-"}</TableCell>
                                <TableCell>{row.elearningId || "-"}</TableCell>
                                <TableCell>{row.elearningType || "-"}</TableCell>
                                <TableCell align="right">{row.lastScore ?? "-"}</TableCell>
                                <TableCell align="center">
                                    <IconButton
                                        onClick={() => handlePush(row.playerId)}
                                        disabled={loadingId === row.playerId}
                                    >
                                        {loadingId === row.playerId
                                            ? <CircularProgress size={20} />
                                            : <SyncIcon />}
                                    </IconButton>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Snackbar for Feedback */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={6000}
                onClose={() => setSnackbar({ ...snackbar, open: false })}
                message={snackbar.message}
                severity={snackbar.severity}
            />
        </Box>
    );
}
