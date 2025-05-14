'use client';

import { Box, Button, Stack } from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import SettingsIcon from '@mui/icons-material/Settings';

export default function SidebarMenu({ tab, setTab }) {
    return (
        <Box
            width={250}
            sx={{
                backgroundColor: '#fff',
                boxShadow: 2,
                minHeight: '100vh',
                p: 2,
                display: 'flex',
                flexDirection: 'column',
            }}
        >

            <Stack spacing={2}>
                <Button
                    fullWidth
                    variant={tab === 'profile' ? 'contained' : 'outlined'}
                    color="error"
                    startIcon={<PersonIcon />}
                    onClick={() => setTab('profile')}
                >
                    Akun Saya
                </Button>
                <Button
                    fullWidth
                    variant={tab === 'achievement' ? 'contained' : 'outlined'}
                    color="error"
                    startIcon={<EmojiEventsIcon />}
                    onClick={() => setTab('achievement')}
                >
                    Pencapaian
                </Button>
                <Button
                    fullWidth
                    variant={tab === 'setting' ? 'contained' : 'outlined'}
                    color="error"
                    startIcon={<SettingsIcon />}
                    onClick={() => setTab('setting')}
                >
                    Pengaturan
                </Button>
            </Stack>
        </Box>
    );
}
