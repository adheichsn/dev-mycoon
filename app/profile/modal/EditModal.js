'use client';

import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    TextField,
    Select,
    MenuItem,
    Button,
    Grid,
    InputLabel,
    FormControl,
} from '@mui/material';
import { useEffect, useState } from 'react';

export default function EditModal({ onClose, data, onSave, open = true }) {
    const [form, setForm] = useState({
        id: data.id,
        name: data.name || '',
        email: data.email || '',
        username: data.username || '',
        location: data.location || '',
        job_position: data.job_position || '',
        trex: data.trex || '',
        division_id: data.division_id || '',
        witel_id: data.witel_id || ''
    });

    const [divisions, setDivisions] = useState([]);
    const [witels, setWitels] = useState([]);

    useEffect(() => {
        const fetchDivisions = async () => {
            const res = await fetch('/api/users/divisions');
            const data = await res.json();
            setDivisions(data);
        };
        fetchDivisions();
    }, []);

    useEffect(() => {
        if (form.division_id) {
            const fetchWitels = async () => {
                const res = await fetch(`/api/users/witels?division_id=${form.division_id}`);
                const data = await res.json();
                setWitels(data);
            };
            fetchWitels();
        } else {
            setWitels([]);
            setForm((prev) => ({ ...prev, witel_id: '' }));
        }
    }, [form.division_id]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.name || !form.username) {
            alert("Name and Username are required.");
            return;
        }
        try {
            await onSave(form);
            onClose();
        } catch (err) {
            console.error("Failed to update profile:", err);
        }
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
            <form onSubmit={handleSubmit}>
                <DialogTitle>Edit Profile</DialogTitle>
                <DialogContent dividers>
                    <Grid container spacing={2}>
                        {[
                            { label: 'Name', name: 'name', required: true },
                            { label: 'Email', name: 'email' },
                            { label: 'Username', name: 'username', required: true },
                            { label: 'Location', name: 'location' },
                            { label: 'Job Position', name: 'job_position' },
                            { label: 'Trex', name: 'trex' },
                        ].map(({ label, name, required }) => (
                            <Grid item xs={12} key={name}>
                                <TextField
                                    fullWidth
                                    label={label}
                                    name={name}
                                    value={form[name]}
                                    onChange={handleChange}
                                    required={required}
                                />
                            </Grid>
                        ))}

                        <Grid item xs={12}>
                            <FormControl fullWidth>
                                <InputLabel>Division</InputLabel>
                                <Select
                                    name="division_id"
                                    value={form.division_id}
                                    onChange={handleChange}
                                    label="Division"
                                >
                                    <MenuItem value="">
                                        <em>Select Division</em>
                                    </MenuItem>
                                    {divisions.map((d) => (
                                        <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        </Grid>

                        <Grid item xs={12}>
                            <FormControl fullWidth>
                                <InputLabel>Witel</InputLabel>
                                <Select
                                    name="witel_id"
                                    value={form.witel_id}
                                    onChange={handleChange}
                                    label="Witel"
                                >
                                    <MenuItem value="">
                                        <em>Select Witel</em>
                                    </MenuItem>
                                    {witels.map((w) => (
                                        <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        </Grid>
                    </Grid>
                </DialogContent>

                <DialogActions>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button type="submit" variant="contained" color="error">
                        Save
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
}
