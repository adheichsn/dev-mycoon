"use client";

import { useState, useEffect } from "react";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    MenuItem,
    Stack,
} from "@mui/material";
import { useNotification } from "@/app/context/NotificationContext";
import UserBadgeList from "../components/UserBadgeList";

export default function EditUserModal({ user, onClose, onUpdate }) {
    const { showNotification } = useNotification();
    const [formData, setFormData] = useState({
        name: "",
        username: "",
        location: "",
        job_position: "",
        role: "user",
    });

    useEffect(() => {
        if (user) {
            setFormData({
                name: user.name || "",
                username: user.username || "",
                location: user.location || "",
                job_position: user.job_position || "",
                role: user.role || "user",
            });
        }
    }, [user]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const res = await fetch(`/api/users/${user.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(formData),
        });

        if (res.ok) {
            onUpdate();
            showNotification("User updated successfully!", "success");
            onClose();
        } else {
            const error = await res.json();
            showNotification("Failed to update user: " + error.message, "error");
        }
    };

    if (!user) return null;

    return (
        <Dialog open={!!user} onClose={onClose} maxWidth="sm" fullWidth>
            <form onSubmit={handleSubmit}>
                <DialogTitle>Edit User</DialogTitle>
                <DialogContent>
                    <Stack spacing={2} mt={1}>
                        <TextField
                            label="Name"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            required
                            fullWidth
                        />
                        <TextField
                            label="Username"
                            name="username"
                            value={formData.username}
                            onChange={handleChange}
                            fullWidth
                        />
                        <TextField
                            label="Location"
                            name="location"
                            value={formData.location}
                            onChange={handleChange}
                            fullWidth
                        />
                        <TextField
                            label="Job Position"
                            name="job_position"
                            value={formData.job_position}
                            onChange={handleChange}
                            fullWidth
                        />
                        <TextField
                            label="Role"
                            name="role"
                            value={formData.role}
                            onChange={handleChange}
                            select
                            fullWidth
                        >
                            <MenuItem value="user">User</MenuItem>
                            <MenuItem value="admin">Admin</MenuItem>
                        </TextField>
                    </Stack>

                    {/* Badge Section */}
                    <UserBadgeList userId={user.id} onChange={onUpdate} />
                </DialogContent>

                <DialogActions>
                    <Button onClick={onClose} color="inherit">Cancel</Button>
                    <Button type="submit" variant="contained" color="primary">Save</Button>
                </DialogActions>
            </form>
        </Dialog>
    );
}
