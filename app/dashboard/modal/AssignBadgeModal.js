"use client";

import {
    Dialog, DialogTitle, DialogContent, DialogActions,
    TextField, Button, MenuItem, Snackbar, Alert
} from "@mui/material";
import { useEffect, useState } from "react";

export default function AssignBadgeModal({ user, onClose, onAssigned = () => {} }) {
    const [badges, setBadges] = useState([]);
    const [selectedLabel, setSelectedLabel] = useState("");
    const [message, setMessage] = useState(null);
    const [severity, setSeverity] = useState("success");

    useEffect(() => {
        const fetchBadges = async () => {
            const res = await fetch("/api/badges");
            const data = await res.json();
            if (Array.isArray(data)) setBadges(data);
        };
        fetchBadges();
    }, []);

    const handleAssign = async () => {
        const res = await fetch(`/api/users/${user.id}/badges`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ badgeLabel: selectedLabel }),
        });

        const data = await res.json();

        if (res.ok) {
            setMessage("Badge assigned successfully");
            setSeverity("success");
            setTimeout(() => {
                onClose();
                onAssigned(); // refresh user badges
                setMessage(null);
            }, 1000);
        } else {
            setSeverity("error");
            setMessage(data.error || "Failed to assign badge");
        }
    };

    return (
        <>
            <Dialog open={!!user} onClose={onClose}>
                <DialogTitle>Assign Badge to {user?.name}</DialogTitle>
                <DialogContent>
                    <TextField
                        select
                        label="Select Badge"
                        fullWidth
                        value={selectedLabel}
                        onChange={(e) => setSelectedLabel(e.target.value)}
                        margin="dense"
                    >
                        {badges.map((badge) => (
                            <MenuItem key={badge.id} value={badge.label}>
                                {badge.label}
                            </MenuItem>
                        ))}
                    </TextField>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button
                        onClick={handleAssign}
                        variant="contained"
                        disabled={!selectedLabel}
                    >
                        Assign
                    </Button>
                </DialogActions>
            </Dialog>

            <Snackbar
                open={!!message}
                autoHideDuration={3000}
                onClose={() => setMessage(null)}
                anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
            >
                <Alert severity={severity}>{message}</Alert>
            </Snackbar>
        </>
    );
}
