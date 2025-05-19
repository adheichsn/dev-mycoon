'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import {
    Box, Typography, CircularProgress, Card, CardContent, CardMedia, Paper
} from '@mui/material';
import BadgeModal from '../modal/BadgeModal';

export default function AchievementSection() {
    const { data: session } = useSession();
    const userId = session?.user?.id;

    const [badges, setBadges] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedBadge, setSelectedBadge] = useState(null);

    useEffect(() => {
        if (!userId) return;

        const fetchBadges = async () => {
            try {
                const res = await fetch(`/api/users/${userId}/badges/status`);
                if (!res.ok) throw new Error(await res.text());
                const badgeData = await res.json();

                setBadges(badgeData);

                const newOnes = badgeData.filter((b) => b.owned);
                localStorage.setItem(`badgeHistory-${userId}`, JSON.stringify(newOnes));
            } catch (err) {
                console.error('Badge fetch error:', err);
            } finally {
                setLoading(false);
            }
        };

        fetchBadges();
    }, [userId]);

    const ownedBadges = badges.filter((b) => b.owned);
    const lockedBadges = badges.filter((b) => !b.owned);

    const renderBadgeList = (badgeList, isOwned) => (
        <Box display="flex" flexDirection="column" gap={2}>
            {badgeList.map((badge) => (
                <Card
                    key={badge.id}
                    onClick={() => isOwned && setSelectedBadge(badge)}
                    sx={{
                        display: 'flex',
                        cursor: isOwned ? 'pointer' : 'default',
                        opacity: isOwned ? 1 : 0.6,
                        filter: isOwned ? 'none' : 'grayscale(100%)',
                        transition: 'transform 0.2s',
                        '&:hover': {
                            transform: isOwned ? 'scale(1.01)' : 'none',
                        },
                    }}
                >
                    <CardMedia
                        component="img"
                        image={badge.image_url}
                        alt={badge.label}
                        sx={{ width: 200, objectFit: 'contain', p: 2 }}
                    />
                    <CardContent sx={{ flex: 1 }}>
                        <Typography variant="subtitle1" fontWeight="bold">
                            {badge.label}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            {badge.description}
                        </Typography>
                    </CardContent>
                </Card>
            ))}
        </Box>
    );

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" py={10}>
                <CircularProgress color="error" />
            </Box>
        );
    }

    return (
        <Box px={{ xs: 2, md: 4 }} py={4}>
            <Paper elevation={2} sx={{ p: 3 }}>
                <Typography variant="h6" fontWeight="bold" mb={2}>Pencapaian</Typography>

                {ownedBadges.length > 0 && (
                    <>
                        <Typography variant="subtitle1" fontWeight="medium" mb={2}>
                            Selamat! Badge ini sudah kamu miliki
                        </Typography>
                        {renderBadgeList(ownedBadges, true)}
                    </>
                )}

                {lockedBadges.length > 0 && (
                    <>
                        <Typography variant="subtitle1" fontWeight="medium" mt={5} mb={2}>
                            Terkunci. Capai target untuk membukanya
                        </Typography>
                        {renderBadgeList(lockedBadges, false)}
                    </>
                )}
            </Paper>

            {selectedBadge && (
                <BadgeModal badge={selectedBadge} onClose={() => setSelectedBadge(null)} />
            )}
        </Box>
    );
}
