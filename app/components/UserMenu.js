import { useState } from 'react';
import { signOut } from 'next-auth/react';
import {
    Menu, MenuItem, IconButton, Avatar, Typography, Divider,
    Grow, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Button
} from '@mui/material';

export default function UserMenu({ user }) {
    const [anchorEl, setAnchorEl] = useState(null);
    const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
    const open = Boolean(anchorEl);

    const handleClick = (event) => setAnchorEl(event.currentTarget);
    const handleClose = () => setAnchorEl(null);

    const handleLogoutConfirm = () => {
        // Bersihkan local/session storage & cookie
        localStorage.clear();
        sessionStorage.clear();
        document.cookie.split(";").forEach((c) => {
            document.cookie = c
                .replace(/^ +/, "")
                .replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/");
        });

        // Logout dan redirect
        signOut({ callbackUrl: '/pages/login' });
    };

    return (
        <>
            <IconButton onClick={handleClick} size="small" sx={{ ml: 2 }} aria-label="User Avatar">
                <Avatar
                    alt={user?.name}
                    src={
                        user?.profile_picture?.startsWith('/uploads/')
                            ? `${user.profile_picture}?t=${Date.now()}`
                            : '/Defaultavatar.png'
                    }
                    sx={{ width: 35, height: 35 }}
                />
            </IconButton>

            <Menu
                anchorEl={anchorEl}
                open={open}
                onClose={handleClose}
                TransitionComponent={Grow}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                PaperProps={{ elevation: 4, sx: { mt: 1.5, minWidth: 220, borderRadius: 2 } }}
            >
                <Typography variant="subtitle1" sx={{ px: 2, pt: 1 }}>{user?.name}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ px: 2 }}>{user?.email}</Typography>
                <Typography variant="caption" color="error" sx={{ px: 2, pb: 1 }}>{user?.division}</Typography>
                <Divider />

                <MenuItem onClick={() => (window.location.href = '/profile?page=profile')}>Akun Saya</MenuItem>
                <MenuItem onClick={() => (window.location.href = '/profile?page=achievement')}>Pencapaian</MenuItem>
                <MenuItem onClick={() => (window.location.href = '/profile?page=setting')}>Pengaturan</MenuItem>

                {/* Dashboard only for admin */}
                {user?.role === 'admin' && [
                    <Divider key="divider-dashboard" />,
                    <MenuItem
                        key="dashboard"
                        onClick={() => (window.location.href = '/dashboard')}
                    >
                        Dashboard
                    </MenuItem>
                ]}

                <Divider />
                <MenuItem
                    onClick={() => {
                        setLogoutDialogOpen(true);
                        handleClose();
                    }}
                >
                    Keluar
                </MenuItem>
            </Menu>

            {/* Logout Confirmation Dialog */}
            <Dialog
                open={logoutDialogOpen}
                onClose={() => setLogoutDialogOpen(false)}
            >
                <DialogTitle>Konfirmasi Logout</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        Apakah Anda yakin ingin keluar dari akun?
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setLogoutDialogOpen(false)} color="primary">
                        Batal
                    </Button>
                    <Button onClick={handleLogoutConfirm} color="error" variant="contained">
                        Ya, Logout
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
}
