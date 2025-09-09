"use client";

import { useEffect, useState, useMemo } from "react";
import {
    Box,
    Typography,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    FormControl,
    Select,
    MenuItem,
    InputLabel,
    Toolbar,
    Grid,
    Button,
    CircularProgress,
    Alert,
} from "@mui/material";

const ID_NUMBER = new Intl.NumberFormat("id-ID");
const ID_DATETIME = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
});

export default function LeaderboardPage() {
    const [leaderboard, setLeaderboard] = useState([]);
    const [timeRange, setTimeRange] = useState("all"); // "day" | "week" | "month" | "all"
    const [stage, setStage] = useState("all"); // "all" | keys below
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState("");

    const qs = useMemo(() => {
        const params = new URLSearchParams({
            timeRange,
            stage,
            // cache buster supaya selalu fresh
            _t: String(Date.now()),
        });
        return params.toString();
    }, [timeRange, stage]);

    useEffect(() => {
        fetchLeaderboard();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [qs]);

    const fetchLeaderboard = async () => {
        setLoading(true);
        setErr("");
        try {
            const res = await fetch(`/api/leaderboard?${qs}`, { cache: "no-store" });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data?.error || "Gagal memuat leaderboard");
            }
            setLeaderboard(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error("Failed to fetch leaderboard:", error);
            setErr(error.message);
            setLeaderboard([]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Box p={3}>
            <Typography variant="h4" gutterBottom>
                Leaderboard
            </Typography>

            <Paper sx={{ p: 2, mb: 3 }}>
                <Grid container spacing={2} alignItems="center">
                    <Grid item xs={12} md={3}>
                        <FormControl fullWidth>
                            <InputLabel id="time-range-label">Time Range</InputLabel>
                            <Select
                                labelId="time-range-label"
                                value={timeRange}
                                label="Time Range"
                                onChange={(e) => setTimeRange(e.target.value)}
                            >
                                <MenuItem value="day">Daily (24h)</MenuItem>
                                <MenuItem value="week">Weekly (7 hari)</MenuItem>
                                <MenuItem value="month">Monthly (30 hari)</MenuItem>
                                <MenuItem value="all">All Time</MenuItem>
                            </Select>
                        </FormControl>
                    </Grid>

                    <Grid item xs={12} md={4}>
                        <FormControl fullWidth>
                            <InputLabel id="stage-filter-label">Stage</InputLabel>
                            <Select
                                labelId="stage-filter-label"
                                value={stage}
                                label="Stage"
                                onChange={(e) => setStage(e.target.value)}
                            >
                                <MenuItem value="all">All</MenuItem>
                                <MenuItem value="prospecting_and_profiling">Prospecting & Profiling</MenuItem>
                                <MenuItem value="rapport">Rapport</MenuItem>
                                <MenuItem value="probing">Probing</MenuItem>
                                <MenuItem value="solution">Solution</MenuItem>
                                <MenuItem value="objection_and_closing">Objection & Closing</MenuItem>
                            </Select>
                        </FormControl>
                    </Grid>

                    <Grid item xs={12} md="auto">
                        <Button variant="outlined" onClick={fetchLeaderboard} disabled={loading}>
                            {loading ? "Loading..." : "Refresh"}
                        </Button>
                    </Grid>
                </Grid>
            </Paper>

            {err && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {err}
                </Alert>
            )}

            <TableContainer component={Paper}>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>No</TableCell>
                            <TableCell>Name</TableCell>
                            <TableCell align="right">Total Score</TableCell>
                            <TableCell>First Played</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={4} align="center">
                                    <CircularProgress size={24} />
                                </TableCell>
                            </TableRow>
                        ) : leaderboard.length > 0 ? (
                            leaderboard.map((user, index) => (
                                <TableRow key={user.userId ?? index}>
                                    <TableCell>{index + 1}</TableCell>
                                    <TableCell>{user.name}</TableCell>
                                    <TableCell align="right">{ID_NUMBER.format(user.totalScore || 0)}</TableCell>
                                    <TableCell>
                                        {user.firstPlayAt ? ID_DATETIME.format(new Date(user.firstPlayAt)) : "-"}
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={4} align="center">
                                    No data found.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
        </Box>
    );
}
