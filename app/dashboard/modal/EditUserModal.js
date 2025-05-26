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
import UserBadgeList from "../components/UserBadgeList";

export default function EditUserModal({ user, onClose, onUpdate }) {
    const [formData, setFormData] = useState({
        name: "",
        email: "",
        username: "",
        location: "",
        job_position: "",
        role: "user",
        gender: "none", // ✅ tambahkan gender
        division_id: "",
        witel_id: "",
    });

    const [divisions, setDivisions] = useState([]);
    const [witels, setWitels] = useState([]);
    const [usernameError, setUsernameError] = useState("");

    useEffect(() => {
        if (user) {
            setFormData({
                name: user.name || "",
                email: user.email || "",
                username: user.username || "",
                location: user.location || "",
                job_position: user.job_position || "",
                role: user.role || "user",
                gender: user.gender || "none", // ✅ isi awal gender
                division_id: user.division_id || "",
                witel_id: user.witel_id || "",
            });
        }

        fetch("/api/users/divisions")
            .then(res => res.json())
            .then(setDivisions);
    }, [user]);

    useEffect(() => {
        if (formData.division_id) {
            fetch(`/api/users/witels?division_id=${formData.division_id}`)
                .then(res => res.json())
                .then(setWitels);
        } else {
            setWitels([]);
        }
    }, [formData.division_id]);

    const checkUsername = async (username) => {
        if (!username) return;

        try {
            const res = await fetch("/api/users/check-username", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username, id: user?.id }),
            });

            const data = await res.json();
            setUsernameError(data.exists ? "Username already taken" : "");
        } catch (error) {
            console.error("Error checking username:", error);
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData((prev) => ({
            ...prev,
            [name]: ["division_id", "witel_id"].includes(name) ? Number(value) : value,
            ...(name === "division_id" ? { witel_id: "" } : {}),
        }));

        if (name === "username") {
            checkUsername(value);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (usernameError) return;

        const res = await fetch(`/api/users/${user.id}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify(formData),
        });

        if (res.ok) {
            onUpdate();
            onClose();
        } else {
            try {
                const error = await res.json();
                alert("Failed to update user: " + (error.message || "Unknown error"));
            } catch {
                alert("Failed to update user: Unknown error");
            }
        }
    };

    if (!user) return null;

    return (
        <Dialog open={!!user} onClose={onClose} maxWidth="sm" fullWidth>
            <form onSubmit={handleSubmit}>
                <DialogTitle>Edit User</DialogTitle>
                <DialogContent>
                    <Stack spacing={2} mt={1}>
                        <TextField label="Name" name="name" value={formData.name} onChange={handleChange} required fullWidth />
                        <TextField label="Email" name="email" value={formData.email} onChange={handleChange} required fullWidth />
                        <TextField
                            label="Username"
                            name="username"
                            value={formData.username}
                            onChange={handleChange}
                            error={!!usernameError}
                            helperText={usernameError}
                            required
                            fullWidth
                        />
                        <TextField label="Location" name="location" value={formData.location} onChange={handleChange} fullWidth />
                        <TextField label="Job Position" name="job_position" value={formData.job_position} onChange={handleChange} fullWidth />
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

                        <TextField
                            label="Gender"
                            name="gender"
                            value={formData.gender}
                            onChange={handleChange}
                            select
                            fullWidth
                            required
                        >
                            <MenuItem value="PRIA">Pria</MenuItem>
                            <MenuItem value="WANITA">Wanita</MenuItem>
                            <MenuItem value="none">Non-Binary</MenuItem>
                        </TextField>

                        <TextField
                            label="Division"
                            name="division_id"
                            value={formData.division_id}
                            onChange={handleChange}
                            select
                            fullWidth
                            required
                        >
                            <MenuItem value="">– Select Division –</MenuItem>
                            {divisions.map((division) => (
                                <MenuItem key={division.id} value={division.id}>
                                    {division.name}
                                </MenuItem>
                            ))}
                        </TextField>
                        <TextField
                            label="Witel"
                            name="witel_id"
                            value={formData.witel_id}
                            onChange={handleChange}
                            select
                            fullWidth
                            required
                            disabled={!formData.division_id}
                        >
                            <MenuItem value="">– Select Witel –</MenuItem>
                            {witels.map((witel) => (
                                <MenuItem key={witel.id} value={witel.id}>
                                    {witel.name}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Stack>

                    <UserBadgeList userId={user.id} onChange={onUpdate} />
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose} color="inherit">Cancel</Button>
                    <Button type="submit" variant="contained" color="primary" disabled={!!usernameError}>
                        Save
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
}
