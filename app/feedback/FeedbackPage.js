/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import {
    Typography,
    Box,
    Grid,
    Paper,
    Table,
    TableHead,
    TableRow,
    TableCell,
    TableBody,
    TableContainer,
    Select,
    MenuItem,
    InputLabel,
    FormControl,
    TextField,
    Chip,
} from "@mui/material";
import StarIcon from "@mui/icons-material/Star";
import { getSession } from "next-auth/react";

export default function FeedbacksPage() {
    const [feedbacks, setFeedbacks] = useState([]);
    const [filtered, setFiltered] = useState([]);
    const [ratingFilter, setRatingFilter] = useState("All");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const fetchFeedbacks = async () => {
            setLoading(true);
            try {
                const session = await getSession();
                const token = session?.token;

                const res = await fetch("/api/feedback", {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                });

                const data = await res.json();
                if (res.ok && Array.isArray(data.feedback)) {
                    setFeedbacks(data.feedback);
                    setFiltered(data.feedback);
                }
            } catch (err) {
                console.error("Gagal fetch feedback:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchFeedbacks();
    }, []);

    useEffect(() => {
        let result = [...feedbacks];

        if (ratingFilter !== "All") {
            result = result.filter((f) => f.rating.toString() === ratingFilter);
        }

        if (fromDate) {
            result = result.filter((f) => new Date(f.createdAt) >= new Date(fromDate));
        }

        if (toDate) {
            result = result.filter((f) => new Date(f.createdAt) <= new Date(toDate));
        }

        setFiltered(result);
    }, [ratingFilter, fromDate, toDate, feedbacks]);

    const getPercentage = (rating) => {
        const total = feedbacks.length;
        if (total === 0) return "0%";
        const count = feedbacks.filter((f) => f.rating === rating).length;
        return `${Math.round((count / total) * 100)}%`;
    };

    const ratingLabels = ["Poor", "Fair", "Average", "Good", "Excellent"];
    const ratingColors = ["#fdecea", "#fff4e5", "#fffbe6", "#e8f5e9", "#e0f2f1"];

    return (
        <Box className="p-4">
            <Typography variant="h5" className="font-bold mb-4">
                Feedback
            </Typography>

            {/* ✅ Tampilkan GIF saat loading */}
            {loading ? (
                <div className="flex justify-center items-center h-64">
                    <img
                        src="/7309eea5-8379-4523-83b3-71adc47d7ebe.png"
                        alt="Loading..."
                        width={100}
                        height={100}
                    />
                </div>
            ) : (
                <>
                    {/* Stat cards */}
                    <Grid container spacing={2} className="mb-6">
                        <Grid item xs={6} sm={4} md={2}>
                            <Paper sx={{ p: 2, textAlign: "center", backgroundColor: "#e3f2fd" }}>
                                <Typography variant="body2">Total Feedback</Typography>
                                <Typography variant="h6">{feedbacks.length}</Typography>
                            </Paper>
                        </Grid>

                        {[1, 2, 3, 4, 5].map((rate, idx) => (
                            <Grid item xs={6} sm={4} md={2} key={rate}>
                                <Paper sx={{ p: 2, textAlign: "center", backgroundColor: ratingColors[idx] }}>
                                    <Typography variant="body2">
                                        Total Feedback {ratingLabels[idx]}
                                    </Typography>
                                    <Typography variant="h6">
                                        {feedbacks.filter((f) => f.rating === rate).length}
                                    </Typography>
                                    <Chip
                                        label={getPercentage(rate)}
                                        size="small"
                                        sx={{ mt: 1, fontSize: 12, fontWeight: 600 }}
                                    />
                                </Paper>
                            </Grid>
                        ))}
                    </Grid>

                    {/* Filter */}
                    <Box className="flex flex-wrap items-center gap-4 mb-4">
                        <FormControl size="small" sx={{ minWidth: 120 }}>
                            <InputLabel>Rating</InputLabel>
                            <Select
                                value={ratingFilter}
                                label="Rating"
                                onChange={(e) => setRatingFilter(e.target.value)}
                            >
                                <MenuItem value="All">All</MenuItem>
                                {[1, 2, 3, 4, 5].map((r) => (
                                    <MenuItem key={r} value={r}>
                                        {ratingLabels[r - 1]}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <TextField
                            label="From"
                            type="date"
                            size="small"
                            InputLabelProps={{ shrink: true }}
                            value={fromDate}
                            onChange={(e) => setFromDate(e.target.value)}
                        />

                        <TextField
                            label="To"
                            type="date"
                            size="small"
                            InputLabelProps={{ shrink: true }}
                            value={toDate}
                            onChange={(e) => setToDate(e.target.value)}
                        />
                    </Box>

                    {/* Table */}
                    <Paper elevation={1}>
                        <TableContainer>
                            <Table size="small">
                                <TableHead>
                                    <TableRow sx={{ backgroundColor: "#f8f9fa" }}>
                                        <TableCell>No</TableCell>
                                        <TableCell>User Name</TableCell>
                                        <TableCell>Email</TableCell>
                                        <TableCell>Message</TableCell>
                                        <TableCell>Rating</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {filtered.map((f, index) => (
                                        <TableRow key={f.id}>
                                            <TableCell>{index + 1}</TableCell>
                                            <TableCell>{f.name}</TableCell>
                                            <TableCell>{f.email}</TableCell>
                                            <TableCell>{f.message}</TableCell>
                                            <TableCell>
                                                {[...Array(f.rating)].map((_, i) => (
                                                    <StarIcon key={i} fontSize="small" color="warning" />
                                                ))}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>

                        {filtered.length === 0 && (
                            <Typography className="text-center py-4 text-gray-500">
                                No feedback found.
                            </Typography>
                        )}
                    </Paper>
                </>
            )}
        </Box>
    );
}
