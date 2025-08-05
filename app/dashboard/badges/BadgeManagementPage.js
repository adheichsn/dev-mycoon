/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState, useCallback } from "react";
import {
    Button,
    IconButton,
    Card,
    Typography,
    Grid,
    Dialog,
    DialogTitle,
    DialogContent,
    TextField,
    DialogActions,
    Tooltip,
    Box,
    Snackbar,
    Alert,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import Image from "next/image";

export default function BadgeManagementPage() {
    const [badges, setBadges] = useState([]);
    const [selectedBadge, setSelectedBadge] = useState(null);
    const [openCreate, setOpenCreate] = useState(false);
    const [openEdit, setOpenEdit] = useState(false);
    const [openConfirm, setOpenConfirm] = useState(false);
    const [newBadge, setNewBadge] = useState({
        label: "",
        description: "",
        image_url: "",
    });
    const [editBadge, setEditBadge] = useState(null);
    const [badgeToDelete, setBadgeToDelete] = useState(null);
    const [loading, setLoading] = useState(false);

    const [snackbar, setSnackbar] = useState({
        open: false,
        message: "",
        severity: "info",
    });

    const showSnackbar = (message, severity = "info") => {
        setSnackbar({ open: true, message, severity });
    };

    const fetchBadges = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/badges");
            const data = await res.json();
            if (Array.isArray(data)) setBadges(data);
        } catch (err) {
            console.error("Gagal fetch badges", err);
            showSnackbar("Gagal memuat badges", "error");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchBadges();
    }, [fetchBadges]);

    const handleCreate = async () => {
        const res = await fetch("/api/badges/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(newBadge),
        });

        if (res.ok) {
            setOpenCreate(false);
            setNewBadge({ label: "", description: "", image_url: "" });
            fetchBadges();
            showSnackbar("Badge berhasil ditambahkan", "success");
        } else {
            const err = await res.json();
            showSnackbar("Gagal tambah badge: " + err.error, "error");
        }
    };

    const confirmDelete = (badge) => {
        setBadgeToDelete(badge);
        setOpenConfirm(true);
    };

    const handleDeleteConfirmed = async () => {
        if (!badgeToDelete) return;
        const res = await fetch(`/api/badges/${badgeToDelete.id}`, {
            method: "DELETE",
        });
        if (res.ok) {
            fetchBadges();
            showSnackbar("Badge berhasil dihapus", "success");
        } else {
            showSnackbar("Gagal hapus badge.", "error");
        }
        setOpenConfirm(false);
        setBadgeToDelete(null);
    };

    const handleEditSave = async () => {
        const res = await fetch(`/api/badges/${editBadge.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(editBadge),
        });

        if (res.ok) {
            setOpenEdit(false);
            setEditBadge(null);
            fetchBadges();
            showSnackbar("Badge berhasil diperbarui", "success");
        } else {
            const err = await res.json();
            showSnackbar("Gagal update badge: " + err.error, "error");
        }
    };

    return (
        <div className="p-4">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold font-sans">Manage Badges</h2>
                <Button variant="contained" onClick={() => setOpenCreate(true)}>
                    Add Badge
                </Button>
            </div>

            {loading ? (
                <div className="flex justify-center items-center h-64">
                    <Image
                        src="/image/fireee.gif"
                        alt="Loading..."
                        width={100}
                        height={100}
                    />
                </div>
            ) : (
                <Grid container spacing={3}>
                    <Box
                        sx={{
                            display: "grid",
                            gridTemplateColumns: {
                                xs: "1fr",
                                sm: "repeat(2, 1fr)",
                                md: "repeat(3, 1fr)",
                                lg: "repeat(4, 1fr)",
                            },
                            gap: 3,
                        }}
                    >
                        {badges.map((badge) => (
                            <Card
                                key={badge.id}
                                sx={{
                                    p: 2,
                                    borderRadius: 3,
                                    boxShadow: 3,
                                    display: "flex",
                                    flexDirection: "column",
                                    justifyContent: "space-between",
                                    transition: "0.2s ease-in-out",
                                    "&:hover": {
                                        transform: "scale(1.02)",
                                        boxShadow: 6,
                                    },
                                }}
                            >
                                <Box display="flex" flexDirection="column" alignItems="center" textAlign="center">
                                    <Box
                                        component="img"
                                        src={badge.image_url}
                                        alt={badge.label}
                                        sx={{
                                            width: 80,
                                            height: 80,
                                            objectFit: "cover",
                                            borderRadius: "50%",
                                            mb: 2,
                                            border: "2px solid #eee",
                                        }}
                                    />
                                    <Typography variant="h6" fontWeight="bold" gutterBottom>
                                        {badge.label}
                                    </Typography>
                                    <Typography
                                        variant="body2"
                                        color="text.secondary"
                                        sx={{
                                            mb: 2,
                                            display: "-webkit-box",
                                            WebkitBoxOrient: "vertical",
                                            WebkitLineClamp: 2,
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                        }}
                                    >
                                        {badge.description}
                                    </Typography>
                                </Box>
                                <Box display="flex" justifyContent="center" gap={1} mt="auto">
                                    <Tooltip title="Assign to user">
                                        <IconButton color="primary" onClick={() => setSelectedBadge(badge)}>
                                            <AddIcon />
                                        </IconButton>
                                    </Tooltip>
                                    <Tooltip title="Edit badge">
                                        <IconButton
                                            color="secondary"
                                            onClick={() => {
                                                setEditBadge(badge);
                                                setOpenEdit(true);
                                            }}
                                        >
                                            <EditIcon />
                                        </IconButton>
                                    </Tooltip>
                                    <Tooltip title="Delete badge">
                                        <IconButton color="error" onClick={() => confirmDelete(badge)}>
                                            <DeleteIcon />
                                        </IconButton>
                                    </Tooltip>
                                </Box>
                            </Card>
                        ))}
                    </Box>
                </Grid>
            )}

            {/* Create Badge Modal */}
            <Dialog open={openCreate} onClose={() => setOpenCreate(false)} maxWidth="sm" fullWidth>
                <DialogTitle>Add New Badge</DialogTitle>
                <DialogContent dividers>
                    <TextField
                        label="Label"
                        fullWidth
                        margin="normal"
                        value={newBadge.label}
                        onChange={(e) => setNewBadge({ ...newBadge, label: e.target.value })}
                    />
                    <TextField
                        label="Description"
                        fullWidth
                        margin="normal"
                        value={newBadge.description}
                        onChange={(e) => setNewBadge({ ...newBadge, description: e.target.value })}
                    />
                    <TextField
                        label="Image URL"
                        fullWidth
                        margin="normal"
                        value={newBadge.image_url}
                        onChange={(e) => setNewBadge({ ...newBadge, image_url: e.target.value })}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button onClick={handleCreate} variant="contained">Save</Button>
                </DialogActions>
            </Dialog>

            {/* Edit Badge Modal */}
            <Dialog open={openEdit} onClose={() => setOpenEdit(false)} maxWidth="sm" fullWidth>
                <DialogTitle>Edit Badge</DialogTitle>
                <DialogContent dividers>
                    <TextField
                        label="Label"
                        fullWidth
                        margin="normal"
                        value={editBadge?.label || ""}
                        onChange={(e) => setEditBadge({ ...editBadge, label: e.target.value })}
                    />
                    <TextField
                        label="Description"
                        fullWidth
                        margin="normal"
                        value={editBadge?.description || ""}
                        onChange={(e) => setEditBadge({ ...editBadge, description: e.target.value })}
                    />
                    <TextField
                        label="Image URL"
                        fullWidth
                        margin="normal"
                        value={editBadge?.image_url || ""}
                        onChange={(e) => setEditBadge({ ...editBadge, image_url: e.target.value })}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpenEdit(false)}>Cancel</Button>
                    <Button onClick={handleEditSave} variant="contained">Save Changes</Button>
                </DialogActions>
            </Dialog>

            {/* Confirm Delete Dialog */}
            <Dialog open={openConfirm} onClose={() => setOpenConfirm(false)}>
                <DialogTitle>Hapus Badge?</DialogTitle>
                <DialogContent>
                    Apakah kamu yakin ingin menghapus badge{" "}
                    <strong>{badgeToDelete?.label}</strong>?
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpenConfirm(false)}>Batal</Button>
                    <Button onClick={handleDeleteConfirmed} color="error" variant="contained">
                        Hapus
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Snackbar */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={4000}
                onClose={() => setSnackbar({ ...snackbar, open: false })}
                anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
            >
                <Alert
                    onClose={() => setSnackbar({ ...snackbar, open: false })}
                    severity={snackbar.severity}
                    sx={{ width: "100%" }}
                >
                    {snackbar.message}
                </Alert>
            </Snackbar>

            {/* Credit Footer */}
            <div className="flex justify-center items-center mt-4 text-sm text-gray-500">
                <span>© 2025 <strong>smarteye.id x Marshall</strong>, All Rights Reserved</span>
            </div>
        </div>
    );
}
