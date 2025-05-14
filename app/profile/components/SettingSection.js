'use client';

import {
    Box,
    Typography,
    TextField,
    Grid,
    Button,
    Paper,
    CircularProgress,
    MenuItem,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Snackbar,
    Alert as MuiAlert,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { getSession } from 'next-auth/react';

export default function SettingSection() {
    const [profile, setProfile] = useState(null);
    const [divisions, setDivisions] = useState([]);
    const [witels, setWitels] = useState([]);
    const [loading, setLoading] = useState(true);

    const [form, setForm] = useState({
        name: '',
        username: '',
        location: '',
        job_position: '',
        division_id: '',
        witel_id: '',
        newEmail: '',
        confirmPassword: '',
        oldPass: '',
        newPass: '',
        confirmPass: '',
    });

    const [openEmailModal, setOpenEmailModal] = useState(false);
    const [openPasswordModal, setOpenPasswordModal] = useState(false);

    const [loadingSave, setLoadingSave] = useState(false);
    const [loadingEmail, setLoadingEmail] = useState(false);
    const [loadingPassword, setLoadingPassword] = useState(false);

    const [snackbar, setSnackbar] = useState({
        open: false,
        message: '',
        severity: 'success',
    });

    const fetchProfile = async () => {
        try {
            const session = await getSession();
            const token = session?.user?.token;

            const res = await fetch('/api/users/profile', {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            const data = await res.json();

            if (res.ok) {
                setProfile(data);
                setForm(prev => ({
                    ...prev,
                    name: data.name || '',
                    username: data.username || '',
                    location: data.location || '',
                    job_position: data.job_position || '',
                    division_id: data.division_id || '',
                    witel_id: data.witel_id || '',
                }));
            } else {
                setSnackbar({ open: true, message: data?.error || 'Gagal memuat profil', severity: 'error' });
            }
        } catch (err) {
            console.error('Fetch error:', err);
            setSnackbar({ open: true, message: 'Terjadi kesalahan saat memuat profil', severity: 'error' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProfile();
        fetch('/api/users/divisions').then(res => res.json()).then(setDivisions);
    }, []);

    useEffect(() => {
        if (form.division_id) {
            fetch(`/api/users/witels?division_id=${form.division_id}`)
                .then(res => res.json())
                .then(setWitels);
        }
    }, [form.division_id]);

    const handleInput = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleSave = async () => {
        const session = await getSession();
        const token = session?.user?.token;
        setLoadingSave(true);

        const res = await fetch('/api/users/profile', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(form),
        });

        const data = await res.json();

        if (res.ok) {
            setSnackbar({ open: true, message: 'Berhasil disimpan', severity: 'success' });
            fetchProfile();
        } else {
            setSnackbar({ open: true, message: data?.error || 'Gagal menyimpan', severity: 'error' });
        }

        setLoadingSave(false);
    };

    const handleEmailUpdate = async () => {
        const session = await getSession();
        const token = session?.user?.token;

        if (!form.newEmail || !/\S+@\S+\.\S+/.test(form.newEmail)) {
            return setSnackbar({ open: true, message: 'Email tidak valid', severity: 'error' });
        }

        if (!form.confirmPassword) {
            return setSnackbar({ open: true, message: 'Password wajib diisi', severity: 'error' });
        }

        setLoadingEmail(true);
        try {
            const res = await fetch('/api/users/change-email', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    newEmail: form.newEmail,
                    password: form.confirmPassword,
                }),
            });

            const data = await res.json();

            if (res.ok) {
                setSnackbar({ open: true, message: 'Email berhasil diubah', severity: 'success' });
                setOpenEmailModal(false);
                fetchProfile();
            } else {
                setSnackbar({ open: true, message: data?.error || 'Gagal ubah email', severity: 'error' });
            }
        } catch {
            setSnackbar({ open: true, message: 'Terjadi kesalahan saat mengubah email', severity: 'error' });
        } finally {
            setLoadingEmail(false);
        }
    };

    const handlePasswordUpdate = async () => {
        const session = await getSession();
        const token = session?.user?.token;

        if (!form.oldPass || !form.newPass || !form.confirmPass) {
            return setSnackbar({ open: true, message: 'Semua field password wajib diisi', severity: 'error' });
        }

        if (form.newPass !== form.confirmPass) {
            return setSnackbar({ open: true, message: 'Konfirmasi password tidak cocok', severity: 'error' });
        }

        setLoadingPassword(true);
        const res = await fetch('/api/users/change-password', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                oldPass: form.oldPass,
                newPass: form.newPass,
                confirmPass: form.confirmPass,
            }),
        });

        if (res.ok) {
            setSnackbar({ open: true, message: 'Password berhasil diubah', severity: 'success' });
            setOpenPasswordModal(false);
            setForm({ ...form, oldPass: '', newPass: '', confirmPass: '' });
        } else {
            const err = await res.text();
            setSnackbar({ open: true, message: err || 'Gagal ubah password', severity: 'error' });
        }

        setLoadingPassword(false);
    };

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" py={10}>
                <CircularProgress color="error" size={60} />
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

    return (
        <>
            <Paper sx={{ p: 4, borderRadius: 3 }}>
                <Typography variant="h6" fontWeight="bold" mb={2}>Pengaturan</Typography>
                <hr style={{ marginBottom: '1.5rem' }} />

                <Grid container spacing={2}>
                    {/* Kiri */}
                    <Grid item xs={12} md={6}>
                        <TextField label="Nama" name="name" fullWidth value={form.name} onChange={handleInput} margin="dense" />
                        <TextField label="Email" fullWidth value={profile.email} disabled margin="dense" />
                        <TextField label="Username" name="username" fullWidth value={form.username} onChange={handleInput} margin="dense" />
                        <TextField label="Location" name="location" fullWidth value={form.location} onChange={handleInput} margin="dense" />
                    </Grid>

                    {/* Kanan */}
                    <Grid item xs={12} md={6}>
                        <TextField label="Divisi Regional" name="division_id" select fullWidth value={form.division_id} onChange={handleInput} margin="dense">
                            <MenuItem value="" disabled>Pilih Divisi</MenuItem>
                            {divisions.map((div) => (
                                <MenuItem key={div.id} value={div.id}>{div.name}</MenuItem>
                            ))}
                        </TextField>
                        <TextField label="Wilayah" name="witel_id" select fullWidth value={form.witel_id} onChange={handleInput} margin="dense">
                            <MenuItem value="" disabled>Pilih Witel</MenuItem>
                            {witels.map((witel) => (
                                <MenuItem key={witel.id} value={witel.id}>{witel.name}</MenuItem>
                            ))}
                        </TextField>
                        <TextField label="Job Position" name="job_position" fullWidth value={form.job_position} onChange={handleInput} margin="dense" />
                    </Grid>
                </Grid>

                <Box mt={4} display="flex" justifyContent="space-between" flexWrap="wrap" gap={2}>
                    <Box display="flex" gap={2}>
                        <Button variant="outlined" color="error" onClick={() => setOpenEmailModal(true)}>Ubah Email</Button>
                        <Button variant="outlined" color="error" onClick={() => setOpenPasswordModal(true)}>Ubah Password</Button>
                    </Box>
                    <Button variant="contained" color="error" sx={{ px: 4 }} onClick={handleSave} disabled={loadingSave}>
                        {loadingSave ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </Button>
                </Box>

                {/* Modal Email */}
                <Dialog open={openEmailModal} onClose={() => setOpenEmailModal(false)} fullWidth maxWidth="sm">
                    <DialogTitle>Ubah Email</DialogTitle>
                    <DialogContent>
                        <TextField label="Email Baru" name="newEmail" fullWidth margin="dense" value={form.newEmail} onChange={handleInput} />
                        <TextField label="Konfirmasi Password" name="confirmPassword" type="password" fullWidth margin="dense" value={form.confirmPassword} onChange={handleInput} />
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setOpenEmailModal(false)}>Batal</Button>
                        <Button variant="contained" color="error" onClick={handleEmailUpdate} disabled={loadingEmail}>
                            {loadingEmail ? 'Mengubah...' : 'Ubah Email'}
                        </Button>
                    </DialogActions>
                </Dialog>

                {/* Modal Password */}
                <Dialog open={openPasswordModal} onClose={() => setOpenPasswordModal(false)} fullWidth maxWidth="sm">
                    <DialogTitle>Ubah Password</DialogTitle>
                    <DialogContent>
                        <TextField label="Password Lama" name="oldPass" type="password" fullWidth margin="dense" value={form.oldPass} onChange={handleInput} />
                        <TextField label="Password Baru" name="newPass" type="password" fullWidth margin="dense" value={form.newPass} onChange={handleInput} />
                        <TextField label="Konfirmasi Password" name="confirmPass" type="password" fullWidth margin="dense" value={form.confirmPass} onChange={handleInput} />
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setOpenPasswordModal(false)}>Batal</Button>
                        <Button variant="contained" color="error" onClick={handlePasswordUpdate} disabled={loadingPassword}>
                            {loadingPassword ? 'Mengubah...' : 'Ubah Password'}
                        </Button>
                    </DialogActions>
                </Dialog>
            </Paper>

            {/* Snackbar (global, di luar Paper) */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={4000}
                onClose={() => setSnackbar({ ...snackbar, open: false })}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            >
                <MuiAlert elevation={6} variant="filled" onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity}>
                    {snackbar.message}
                </MuiAlert>
            </Snackbar>
        </>
    );
}
