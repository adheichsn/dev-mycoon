'use client';
import { useState } from 'react';
import { signOut } from 'next-auth/react';
import { Menu, MenuItem, IconButton, Avatar, Typography, Divider, Grow } from '@mui/material';

export default function UserMenu({ user }) {
    const [anchorEl, setAnchorEl] = useState(null);
    const open = Boolean(anchorEl);

    const handleClick = (event) => setAnchorEl(event.currentTarget);
    const handleClose = () => setAnchorEl(null);

    return (
        <>
            <IconButton onClick={handleClick} size="small" sx={{ ml: 2 }}>
                <Avatar
                    alt={user?.name}
                    src={user?.profile_picture ? `/uploads/${user.profile_picture}` : '/Defaultavatar.png'}
                    sx={{ width: 35, height: 35 }}
                />
            </IconButton>
            <Menu
                anchorEl={anchorEl}
                open={open}
                onClose={handleClose}
                TransitionComponent={Grow}
                anchorOrigin={{
                    vertical: 'bottom',
                    horizontal: 'right',
                }}
                transformOrigin={{
                    vertical: 'top',
                    horizontal: 'right',
                }}
                PaperProps={{
                    elevation: 4,
                    sx: { mt: 1.5, minWidth: 220, borderRadius: 2 }
                }}
            >
                <Typography variant="subtitle1" sx={{ px: 2, pt: 1 }}>
                    {user?.name}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ px: 2 }}>
                    {user?.email}
                </Typography>
                <Typography variant="caption" color="error" sx={{ px: 2, pb: 1 }}>
                    {user?.division}
                </Typography>
                <Divider />
                <MenuItem onClick={() => (window.location.href = '/profile')}>Akun Saya</MenuItem>
                <MenuItem onClick={() => (window.location.href = '/achievement')}>Pencapaian</MenuItem>
                <MenuItem onClick={() => (window.location.href = '/settings')}>Pengaturan</MenuItem>
                <Divider />
                <MenuItem onClick={() => signOut()}>Keluar</MenuItem>
            </Menu>
        </>
    );
}
