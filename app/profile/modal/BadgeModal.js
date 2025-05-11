'use client';

import {
    Box,
    Typography,
    Modal,
    Paper,
    Chip,
    IconButton,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

export default function BadgeModal({ badge, onClose }) {
    if (!badge) return null;

    return (
        <Modal open={!!badge} onClose={onClose}>
            <Box
                display="flex"
                justifyContent="center"
                alignItems="center"
                height="100vh"
                px={2}
            >
                <Paper
                    elevation={4}
                    sx={{
                        position: 'relative',
                        p: 4,
                        width: '100%',
                        maxWidth: 420,
                        borderRadius: 2,
                        textAlign: 'center',
                    }}
                >
                    {/* Close Button */}
                    <IconButton
                        onClick={onClose}
                        sx={{ position: 'absolute', top: 8, right: 8 }}
                    >
                        <CloseIcon />
                    </IconButton>

                    {/* Kotak Badge Image */}
                    <Box
                        component="img"
                        src={badge.image_url}
                        alt={badge.label}
                        sx={{
                            width: 120,
                            height: 120,
                            mx: 'auto',
                            mb: 2,
                            objectFit: 'contain',
                            borderRadius: 1, // NOT fully rounded
                            filter: badge.owned ? 'none' : 'grayscale(100%)',
                            opacity: badge.owned ? 1 : 0.5,
                        }}
                    />

                    {/* Label & Description */}
                    <Typography variant="h6" fontWeight="bold">
                        {badge.label}
                    </Typography>
                    <Typography
                        variant="body2"
                        color="text.secondary"
                        mt={1}
                        sx={{ wordWrap: 'break-word' }}
                    >
                        {badge.description}
                    </Typography>

                    {/* Status */}
                    <Box mt={3}>
                        <Chip
                            label={badge.owned ? 'Unlocked' : 'Locked'}
                            color={badge.owned ? 'success' : 'default'}
                            variant={badge.owned ? 'filled' : 'outlined'}
                        />
                    </Box>
                </Paper>
            </Box>
        </Modal>
    );
}
