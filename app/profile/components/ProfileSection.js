'use client';

import { useEffect, useState } from 'react';
import { getSession } from 'next-auth/react';
import {
    Avatar,
    Box,
    CircularProgress,
    Grid,
    IconButton,
    Paper,
    TextField,
    Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import EditModal from '../modal/EditModal';

export default function ProfileSection() {
    const [open, setOpen] = useState(false);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    const fetchProfile = async () => {
        try {
            const session = await getSession();
            const token = session?.user?.token;

            if (!token) throw new Error('Token tidak ditemukan');

            const res = await fetch('/api/users/profile', {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            const data = await res.json();

            if (res.ok) {
                setProfile(data);
            } else {
                console.error('Gagal ambil profile:', data?.error || res.statusText);
            }
        } catch (err) {
            console.error('Gagal fetch profile:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProfile();
    }, []);

    const handleSave = async (updatedData) => {
        try {
            const session = await getSession();
            const token = session?.user?.token;

            const res = await fetch('/api/users/profile', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(updatedData),
            });

            if (res.ok) {
                fetchProfile();
                setOpen(false);
            } else {
                const err = await res.json();
                console.error('Gagal update profile:', err.error);
            }
        } catch (err) {
            console.error('Gagal update profile:', err);
        }
    };

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" py={10}>
                <CircularProgress color="error" size={70} />
            </Box>
        );
    }

    if (!profile) {
        return (
            <Typography align="center" color="error" mt={4}>
                Gagal memuat data profil.
            </Typography>
        );
    }

    const readonlyFieldStyle = {
        '& .MuiInputBase-input.Mui-disabled': {
            WebkitTextFillColor: '#212121',
        },
        '& .Mui-disabled': {
            backgroundColor: '#fff',
        },
        '& .MuiOutlinedInput-notchedOutline': {
            borderColor: '#ccc',
        },
    };

    return (
        <Paper sx={{ p: 4, borderRadius: 3 }}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
                <Typography variant="h6" fontWeight="bold">Profil Saya</Typography>
                <IconButton onClick={() => setOpen(true)} color="error">
                    <EditIcon />
                </IconButton>
            </Box>

            <Box display="flex" alignItems="center" gap={2} mb={4}>
                <Avatar
                    key={profile.profile_picture}
                    src={
                        profile.profile_picture
                            ? `${profile.profile_picture}?t=${new Date().getTime()}`
                            : '/Defaultavatar.png'
                    }
                    sx={{ width: 72, height: 72 }}
                />
                <Box>
                    <Typography fontWeight="bold" fontSize={18}>{profile.name}</Typography>
                    <Typography fontSize={14} color="text.secondary">{profile.email}</Typography>
                </Box>
            </Box>

            {/* 2 Kolom Grid */}
            <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                    <TextField label="Nama" value={profile.name} fullWidth disabled margin="dense" InputProps={{ readOnly: true }} sx={readonlyFieldStyle} />
                    <TextField label="Email" value={profile.email} fullWidth disabled margin="dense" InputProps={{ readOnly: true }} sx={readonlyFieldStyle} />
                    {/* Tampilkan NIK jika ada */}
                    {profile.nik && (
                        <TextField
                            label="NIK"
                            value={profile.nik}
                            fullWidth
                            disabled
                            margin="dense"
                            InputProps={{ readOnly: true }}
                            sx={readonlyFieldStyle}
                        />
                    )}
                    <TextField label="Username" value={profile.username || '-'} fullWidth disabled margin="dense" InputProps={{ readOnly: true }} sx={readonlyFieldStyle} />

                    <TextField label="Location" value={profile.location || '-'} fullWidth disabled margin="dense" InputProps={{ readOnly: true }} sx={readonlyFieldStyle} />
                    <TextField
                        label="Gender"
                        value={
                            profile.gender === 'PRIA' || profile.gender === 'WANITA'
                                ? profile.gender
                                : 'Tidak Menjawab'
                        }
                        fullWidth
                        disabled
                        margin="dense"
                        InputProps={{ readOnly: true }}
                        sx={readonlyFieldStyle}
                    />
                </Grid>
                <Grid item xs={12} md={6}>
                    <TextField label="Divisi Regional" value={profile.division_name || '-'} fullWidth disabled margin="dense" InputProps={{ readOnly: true }} sx={readonlyFieldStyle} />
                    <TextField label="Wilayah" value={profile.witel_name || '-'} fullWidth disabled margin="dense" InputProps={{ readOnly: true }} sx={readonlyFieldStyle} />
                    <TextField label="Job Position" value={profile.job_position || '-'} fullWidth disabled margin="dense" InputProps={{ readOnly: true }} sx={readonlyFieldStyle} />
                </Grid>
            </Grid>

            {open && (
                <EditModal
                    open={open}
                    data={profile}
                    onClose={() => setOpen(false)}
                    onSave={handleSave}
                />
            )}
        </Paper>
    );
}
