/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import {
    Button, IconButton, Card, CardContent, Typography,
    Grid, Dialog, DialogTitle, DialogContent, TextField,
    DialogActions, Tooltip
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import AssignBadgeModal from "../modal/AssignBadgeModal";

export default function BadgeManagementPage() {
    const [badges, setBadges] = useState([]);
    const [selectedBadge, setSelectedBadge] = useState(null);

    const [openCreate, setOpenCreate] = useState(false);
    const [newBadge, setNewBadge] = useState({ label: "", description: "", image_url: "" });

    const [openConfirm, setOpenConfirm] = useState(false);
    const [badgeToDelete, setBadgeToDelete] = useState(null);

    const fetchBadges = async () => {
        const res = await fetch("/api/badges");
        const data = await res.json();
        if (Array.isArray(data)) setBadges(data);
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
        const res = await fetch(`/api/badges/${badgeToDelete.id}`, { method: "DELETE" });
        if (res.ok) {
            fetchBadges();
        } else {
            alert("❌ Gagal hapus badge.");
        }
        setOpenConfirm(false);
        setBadgeToDelete(null);
    };

    return (
        <div>
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Manage Badges</h2>
                <Button variant="contained" onClick={() => setOpenCreate(true)}>
                    Add Badge
                </Button>
            </div>

            <Grid container spacing={2}>
                {badges.map((badge) => (
                    <Grid item xs={12} sm={6} md={4} key={badge.id}>
                        <Card className="shadow-sm">
                            <CardContent>
                                <img
                                    src={badge.image_url}
                                    alt={badge.label}
                                    className="w-16 h-16 mb-2 object-cover mx-auto"
                                />
                                <Typography variant="h6" align="center">
                                    {badge.label}
                                </Typography>
                                <Typography
                                    variant="body2"
                                    color="textSecondary"
                                    align="center"
                                >
                                    {badge.description}
                                </Typography>
                                <div className="mt-3 flex justify-center gap-2">
                                    <Tooltip title="Assign to user">
                                        <IconButton color="primary" onClick={() => setSelectedBadge(badge)}>
                                            <AddIcon />
                                        </IconButton>
                                    </Tooltip>
                                    <Tooltip title="Delete badge">
                                        <IconButton color="error" onClick={() => confirmDelete(badge)}>
                                            <DeleteIcon />
                                        </IconButton>
                                    </Tooltip>
                                </div>
                            </CardContent>
                        </Card>
                    </Grid>
                ))}
            </Grid>

            {/* Assign Modal */}
            {selectedBadge && (
                <AssignBadgeModal
                    badge={selectedBadge}
                    onClose={() => setSelectedBadge(null)}
                />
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
                    Apakah kamu yakin ingin menghapus badge <strong>{badgeToDelete?.label}</strong>?
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpenConfirm(false)}>Batal</Button>
                    <Button onClick={handleDeleteConfirmed} color="error" variant="contained">
                        Hapus
                    </Button>
                </DialogActions>
            </Dialog>
        </div>
    );
}
