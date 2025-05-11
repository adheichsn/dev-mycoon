'use client';

import { useEffect, useState } from 'react';
import { getSession } from 'next-auth/react';
import {
    Avatar,
    Box,
    CircularProgress,
    Divider,
    Grid,
    IconButton,
    Paper,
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

        if (!token) {
            throw new Error('Token tidak ditemukan');
        }

        const res = await fetch('/api/users/profile', {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });

        const data = await res.json();

        if (!res.ok) {
            console.error('Gagal ambil profile:', data?.error || res.statusText);
        } else {
            setProfile(data);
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
                fetchProfile(); // refresh data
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

    const infoItems = [
        { label: 'Name', value: profile.name },
        { label: 'Email', value: profile.email },
        { label: 'Username', value: profile.username },
        { label: 'Location', value: profile.location },
        { label: 'Job Position', value: profile.job_position },
        { label: 'Division', value: profile.division_name },
        { label: 'Witel', value: profile.witel_name },
    ];

    return (
        <Paper elevation={3} sx={{ p: 4, borderRadius: 2 }}>
            {/* Title + Edit */}
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6" fontWeight="bold">Profile</Typography>
                <IconButton onClick={() => setOpen(true)} color="error">
                    <EditIcon />
                </IconButton>
            </Box>

            <Divider sx={{ mb: 3 }} />

            {/* Avatar + Name + Email */}
            <Box display="flex" alignItems="center" mb={4}>
                <Avatar
                    src={profile.profile_picture || '/Defaultavatar.png'}
                    alt="Avatar"
                    sx={{ width: 72, height: 72 }}
                />
                <Box ml={2}>
                    <Typography fontWeight="medium" fontSize={18}>
                        {profile.name}
                    </Typography>
                    <Typography fontSize={14} color="text.secondary">
                        {profile.email}
                    </Typography>
                </Box>
            </Box>

            {/* Info Table Style */}
            <Grid container spacing={2} direction="column">
                {infoItems.map((item, index) => (
                    <Grid item key={index}>
                        <Box display="flex" gap={2}>
                            <Typography
                                variant="body"
                                color="text.primary"
                                fontWeight="bold"
                                sx={{ minWidth: '200px' }}
                            >
                                {item.label}
                            </Typography>
                            <Typography fontWeight="medium">
                                {item.value || '-'}
                            </Typography>
                        </Box>
                    </Grid>
                ))}
            </Grid>


            {/* Modal Edit */}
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
