'use client';

import { useState } from 'react';
import {
    Dialog, DialogTitle, DialogContent, DialogActions,
    Button, TextField, Avatar, Box, Typography, Snackbar, Alert
} from '@mui/material';
import { getSession } from 'next-auth/react';
import CropImageDialog from '../components/CropImageDialog';

export default function EditModal({ open, onClose, data, onSave }) {
    const [form, setForm] = useState({ ...data });
    const [preview, setPreview] = useState(data?.profile_picture || '/Defaultavatar.png');
    const [file, setFile] = useState(null);
    const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'info' });
    const [cropOpen, setCropOpen] = useState(false);
    const [selectedImageSrc, setSelectedImageSrc] = useState(null);

    const showSnackbar = (message, severity = 'info') => {
        setSnackbar({ open: true, message, severity });
    };
    const handleCloseSnackbar = () => setSnackbar({ ...snackbar, open: false });
    const handleInput = (e) => setForm({ ...form, [e.target.name]: e.target.value });

    const handleFileChange = (e) => {
        const selected = e.target.files[0];
        if (!selected) return;

        if (!['image/jpeg', 'image/png'].includes(selected.type)) {
            showSnackbar('Hanya gambar JPG atau PNG yang diperbolehkan.', 'error');
            return;
        }
        if (selected.size > 2 * 1024 * 1024) {
            showSnackbar('Ukuran maksimal 2MB.', 'error');
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            setSelectedImageSrc(reader.result);
            setCropOpen(true);
        };
        reader.readAsDataURL(selected);
    };

    const handleCropComplete = (croppedBlob) => {
        const croppedFile = new File([croppedBlob], 'avatar-cropped.jpg', { type: 'image/jpeg' });
        setFile(croppedFile);
        const previewUrl = URL.createObjectURL(croppedBlob);
        setPreview(previewUrl);
        showSnackbar('Foto dipotong dan siap diunggah.', 'info');
    };

    const handleDeleteAvatar = async () => {
        try {
            const session = await getSession();
            const token = session?.user?.token;

            const res = await fetch('/api/users/set-default-avatar', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
            });

            const result = await res.json();

            if (res.ok) {
                setPreview(result.imageUrl + `?t=${Date.now()}`);
                setFile(null);
                onSave({ ...form, profile_picture: result.imageUrl });
                showSnackbar('Foto profil Anda dihapus dan diganti ke default.', 'success');

                onClose();
                window.location.reload(); // ✅ Aman fallback untuk refresh session dan UI
            } else {
                showSnackbar('Gagal reset avatar', 'error');
            }
        } catch (err) {
            console.error(err);
            showSnackbar('Terjadi kesalahan saat reset avatar', 'error');
        }
    };

    const handleSubmit = async () => {
        let newImageUrl = form.profile_picture;

        if (file) {
            try {
                const session = await getSession();
                const token = session?.user?.token;

                const formData = new FormData();
                formData.append('file', file);

                const res = await fetch('/api/users/upload-avatar', {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}` },
                    body: formData,
                });

                const result = await res.json();

                if (res.ok) {
                    newImageUrl = result.imageUrl;
                    setPreview(result.imageUrl + `?t=${Date.now()}`);
                    showSnackbar('Foto profil Anda telah diubah.', 'success');
                } else {
                    showSnackbar('Upload avatar gagal: ' + result?.error, 'error');
                    return;
                }
            } catch (err) {
                console.error('Upload error:', err);
                showSnackbar('Terjadi kesalahan saat upload avatar', 'error');
                return;
            }
        }

        onSave({ ...form, profile_picture: newImageUrl });
        setFile(null);
        onClose();
        window.location.reload(); // ✅ Fallback refresh UI + session tanpa logout
    };

    return (
        <>
            <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
                <DialogTitle>Edit Profil</DialogTitle>
                <DialogContent>
                    <Box display="flex" alignItems="center" mb={2}>
                        <Avatar
                            src={preview}
                            alt="Preview"
                            sx={{ width: 90, height: 90, border: '2px solid #ddd', objectFit: 'cover' }}
                            onError={(e) => { e.target.src = '/Defaultavatar.png'; }}
                        />
                        <Box ml={2}>
                            <Button variant="outlined" component="label">
                                PILIH GAMBAR
                                <input
                                    type="file"
                                    accept="image/png, image/jpeg"
                                    hidden
                                    onChange={handleFileChange}
                                />
                            </Button>
                            <Typography variant="caption" color="text.secondary">Maks: 2MB</Typography>
                            <Box mt={1} display="flex" gap={1}>
                                {preview && preview !== '/Defaultavatar.png' && (
                                    <Button variant="text" color="error" onClick={handleDeleteAvatar}>
                                        Hapus Foto
                                    </Button>
                                )}
                            </Box>
                        </Box>
                    </Box>

                    <TextField name="name" label="Nama" fullWidth value={form.name} onChange={handleInput} margin="dense" />
                    <TextField name="username" label="Username" fullWidth value={form.username || ''} onChange={handleInput} margin="dense" />
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>BATAL</Button>
                    <Button variant="contained" color="error" onClick={handleSubmit}>SIMPAN</Button>
                </DialogActions>
            </Dialog>

            <Snackbar
                open={snackbar.open}
                autoHideDuration={3000}
                onClose={handleCloseSnackbar}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
            >
                <Alert severity={snackbar.severity} onClose={handleCloseSnackbar} variant="filled">
                    {snackbar.message}
                </Alert>
            </Snackbar>

            <CropImageDialog
                open={cropOpen}
                imageSrc={selectedImageSrc}
                onClose={() => setCropOpen(false)}
                onCropComplete={handleCropComplete}
            />
        </>
    );
}
