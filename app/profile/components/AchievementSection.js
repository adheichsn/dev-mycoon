'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import BadgeModal from '../modal/BadgeModal';
import {
    Grid,
    Card,
    CardMedia,
    CardContent,
    Typography,
    CircularProgress,
    Tooltip,
} from '@mui/material';

export default function AchievementSection() {
    const [badges, setBadges] = useState([]);
    const [selectedBadge, setSelectedBadge] = useState(null);
    const [loading, setLoading] = useState(true);
    const { data: session } = useSession();
    const userId = session?.user?.id;

    useEffect(() => {
        const fetchBadges = async () => {
            if (!userId) return;
            try {
                const res = await fetch(`/api/users/${userId}/badges/status`);
                if (!res.ok) throw new Error(await res.text());
                const data = await res.json();
                setBadges(data);
            } catch (err) {
                console.error('❌ Badge fetch error:', err);
            } finally {
                setLoading(false);
            }
        };
        fetchBadges();
    }, [userId]);

    if (loading) {
        return (
            <div className="flex justify-center items-center h-[50vh]">
                <CircularProgress color="error" />
            </div>
        );
    }

    const ownedBadges = badges.filter(b => b.owned);
    const lockedBadges = badges.filter(b => !b.owned);

    const renderBadgeGrid = (badgeList, isOwned = true) => (
        <Grid container spacing={3}>
            {badgeList.map((badge, idx) => (
                <Grid item key={idx} xs={12} sm={6} md={3}>
                    <Tooltip title={isOwned ? 'Klik untuk detail' : 'Belum dimiliki'} arrow>
                        <Card
                            onClick={() => isOwned && setSelectedBadge(badge)}
                            sx={{
                                cursor: isOwned ? 'pointer' : 'default',
                                opacity: isOwned ? 1 : 0.5,
                                transition: 'transform 0.2s ease-in-out',
                                '&:hover': {
                                    transform: isOwned ? 'scale(1.03)' : 'none',
                                },
                            }}
                        >
                            <CardMedia
                                component="img"
                                height="140"
                                image={badge.image_url}
                                alt={badge.label}
                                sx={{
                                    objectFit: 'contain',
                                    filter: isOwned ? 'none' : 'grayscale(100%)',
                                    p: 2,
                                }}
                            />
                            <CardContent>
                                <Typography variant="subtitle1" fontWeight="bold">
                                    {badge.label}
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    {badge.description}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Tooltip>
                </Grid>
            ))}
        </Grid>
    );

    return (
        <div className="px-4 py-8">
            <Typography variant="h5" fontWeight="bold" gutterBottom>
                Achievements
            </Typography>

            {ownedBadges.length > 0 && (
                <>
                    <Typography variant="subtitle1" fontWeight="medium" gutterBottom>
                        Your Badges
                    </Typography>
                    {renderBadgeGrid(ownedBadges, true)}
                </>
            )}

            {lockedBadges.length > 0 && (
                <>
                    <Typography variant="subtitle1" fontWeight="medium" gutterBottom mt={6}>
                        Locked Badges
                    </Typography>
                    {renderBadgeGrid(lockedBadges, false)}
                </>
            )}

            {selectedBadge && (
                <BadgeModal badge={selectedBadge} onClose={() => setSelectedBadge(null)} />
            )}
        </div>
    );
}
