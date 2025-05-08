/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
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
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import Image from "next/image";

export default function BadgeManagementPage() {
    const [badges, setBadges] = useState([]);
    const [selectedBadge, setSelectedBadge] = useState(null);
    const [openCreate, setOpenCreate] = useState(false);
    const [newBadge, setNewBadge] = useState({
        label: "",
        description: "",
        image_url: "",
    });
    const [openConfirm, setOpenConfirm] = useState(false);
    const [badgeToDelete, setBadgeToDelete] = useState(null);
    const [loading, setLoading] = useState(false);

    const fetchBadges = async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/badges");
            const data = await res.json();
            if (Array.isArray(data)) setBadges(data);
        } catch (err) {
            console.error("Gagal fetch badges", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchBadges();
    }, []);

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
        } else {
            const err = await res.json();
            alert("❌ Gagal tambah badge: " + err.error);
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
        } else {
            alert("❌ Gagal hapus badge.");
        }
        setOpenConfirm(false);
        setBadgeToDelete(null);
    };

    return (
        <div className="p-4">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold font-sans">Manage Badges</h2>
                <Button variant="contained" onClick={() => setOpenCreate(true)}>
                    Add Badge
                </Button>
            </div>

            {/* ✅ Loading Indicator */}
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
                    {badges.map((badge) => (
                        <Grid item xs={12} sm={6} md={4} lg={3} key={badge.id}>
                            <Card
                                className="shadow-sm flex flex-col justify-between"
                                sx={{ height: 280, display: "flex", p: 2 }}
                            >
                                <Box className="flex-grow flex flex-col items-center text-center">
                                    <img
                                        src={badge.image_url}
                                        alt={badge.label}
                                        className="w-20 h-20 object-cover rounded mb-2"
                                    />
                                    <Typography
                                        variant="subtitle1"
                                        className="font-semibold font-sans"
                                    >
                                        {badge.label}
                                    </Typography>
                                    <Typography
                                        variant="body2"
                                        color="text.secondary"
                                        className="font-sans text-sm opacity-80 mt-1"
                                        sx={{
                                            display: "-webkit-box",
                                            WebkitBoxOrient: "vertical",
                                            WebkitLineClamp: 2,
                                            overflow: "hidden",
                                        }}
                                    >
                                        {badge.description}
                                    </Typography>
                                </Box>
                                <Box className="pt-3 flex justify-center gap-2">
                                    <Tooltip title="Assign to user">
                                        <IconButton
                                            color="primary"
                                            onClick={() => setSelectedBadge(badge)}
                                        >
                                            <AddIcon />
                                        </IconButton>
                                    </Tooltip>
                                    <Tooltip title="Delete badge">
                                        <IconButton
                                            color="error"
                                            onClick={() => confirmDelete(badge)}
                                        >
                                            <DeleteIcon />
                                        </IconButton>
                                    </Tooltip>
                                </Box>
                            </Card>
                        </Grid>
                    ))}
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
                        required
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
                    <Button onClick={handleCreate} variant="contained">
                        Save
                    </Button>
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
                    {/* Credit Footer */}
        <div className="flex justify-center items-center mt-4 text-sm text-gray-500">
            <span>© 2025 <strong>smarteye.id x Marshall</strong>, All Rights Reserved</span>
        </div>
        </div>
    );
}
