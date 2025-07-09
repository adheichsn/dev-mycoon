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
    Button,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
} from "@mui/material";
import StarIcon from "@mui/icons-material/Star";
import { getSession } from "next-auth/react";
import { useRouter } from "next/navigation";

export default function FeedbacksPage() {
    const [feedbacks, setFeedbacks] = useState([]);
    const [filtered, setFiltered] = useState([]);
    const [ratingFilter, setRatingFilter] = useState("All");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [openDialog, setOpenDialog] = useState(false);
    const [selectedId, setSelectedId] = useState(null);

    const router = useRouter();

    useEffect(() => {
        const fetchFeedbacks = async () => {
            const session = await getSession();
            const token = session?.user?.token;
            const role = session?.user?.role;

            if (role !== "admin") {
                router.push("/");
                return;
            }

            try {
                const res = await fetch("/api/feedback", {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                });

                const data = await res.json();
                if (res.ok && Array.isArray(data.feedback)) {
                    setFeedbacks(data.feedback);
                    setFiltered(data.feedback);
                } else {
                    console.error("Gagal ambil feedback:", data);
                }
            } catch (error) {
                console.error("Error fetch:", error);
            }
        };

        fetchFeedbacks();
    }, [router]);

    useEffect(() => {
        let result = [...feedbacks];

        if (ratingFilter !== "All") {
            result = result.filter((f) => f.rating.toString() === ratingFilter);
        }

        if (fromDate) {
            result = result.filter((f) => new Date(f.created_at) >= new Date(fromDate));
        }

        if (toDate) {
            result = result.filter((f) => new Date(f.created_at) <= new Date(toDate));
        }

        setFiltered(result);
    }, [ratingFilter, fromDate, toDate, feedbacks]);

    const handleOpenDialog = (id) => {
        setSelectedId(id);
        setOpenDialog(true);
    };

    const handleCloseDialog = () => {
        setOpenDialog(false);
        setSelectedId(null);
    };

    const getPercentage = (rating) => {
        const total = feedbacks.length;
        if (total === 0) return "0%";
        const count = feedbacks.filter((f) => f.rating === rating).length;
        return `${Math.round((count / total) * 100)}%`;
    };

    const handleExportCSV = () => {
        const headers = ["No", "Name", "Email", "Message", "Rating", "Created At"];
        const rows = filtered.map((f, index) => [
            index + 1,
            f.name,
            f.email,
            f.message.replace(/(\r\n|\n|\r)/gm, " "),
            f.rating,
            new Date(f.created_at).toLocaleString("id-ID", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
            }),
        ]);

        const csvContent = [
            headers.join(";"),
            ...rows.map((row) =>
                row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")
            ),
        ].join("\n");

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `feedbacks_${Date.now()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleDelete = async () => {
        const session = await getSession();
        const token = session?.user?.token;

        try {
            const res = await fetch("/api/feedback", {
                method: "DELETE",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ id: selectedId }),
            });

            if (res.ok) {
                setFeedbacks((prev) => prev.filter((f) => f.id !== selectedId));
            } else {
                const error = await res.json();
                alert("Gagal menghapus: " + error.error);
            }
        } catch (error) {
            console.error("Delete failed:", error);
            alert("Terjadi kesalahan saat menghapus");
        } finally {
            handleCloseDialog();
        }
    };

    const ratingLabels = ["Poor", "Fair", "Average", "Good", "Excellent"];
    const ratingColors = ["#fdecea", "#fff4e5", "#fffbe6", "#e8f5e9", "#e0f2f1"];

    return (
        <Box className="p-4">
            <Typography variant="h5" className="font-bold mb-4">
                Feedback
            </Typography>

            {/* Statistik */}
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
                            <Typography variant="body2">Total {ratingLabels[idx]}</Typography>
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

            {/* Filter dan Export */}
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

                <Button variant="contained" onClick={handleExportCSV}>
                    Export CSV
                </Button>
            </Box>

            {/* Tabel Feedback */}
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
                                <TableCell>Aksi</TableCell>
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
                                    <TableCell>
                                        <Button
                                            color="error"
                                            size="small"
                                            onClick={() => handleOpenDialog(f.id)}
                                        >
                                            Hapus
                                        </Button>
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

            {/* Credit Footer */}
            <div className="flex justify-center items-center mt-4 text-sm text-gray-500">
                <span>© 2025 <strong>smarteye.id x Marshall</strong>, All Rights Reserved</span>
            </div>

            <Dialog
                open={openDialog}
                onClose={handleCloseDialog}
            >
                <DialogTitle>Konfirmasi Penghapusan</DialogTitle>
                <DialogContent>
                    <Typography>Apakah Anda yakin ingin menghapus feedback ini?</Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={handleCloseDialog}>Batal</Button>
                    <Button onClick={handleDelete} color="error" variant="contained">
                        Ya, Hapus
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
