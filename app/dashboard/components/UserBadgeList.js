"use client";

import { useEffect, useState } from "react";
import { Chip, IconButton, Tooltip, Box } from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import { getSession } from "next-auth/react";

export default function UserBadgeList({ userId, onChange = () => {} }) {
    const [badges, setBadges] = useState([]);

    const fetchBadges = async () => {
        try {
            const res = await fetch(`/api/users/${userId}/badges`);
            const data = await res.json();
            if (Array.isArray(data)) setBadges(data);
        } catch (err) {
            console.error("Failed to fetch badges:", err);
        }
    };

    useEffect(() => {
        if (userId) fetchBadges();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId]);

    const handleDelete = async (badgeId) => {
        try {
            const session = await getSession();
            const token = session?.user?.token;

            const res = await fetch(`/api/users/${userId}/badges/${badgeId}`, {
                method: "DELETE",
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            if (res.ok) {
                setBadges((prev) => prev.filter((b) => b.id !== badgeId));
                onChange();
            } else {
                const err = await res.json();
                console.error("❌ Failed to delete badge:", err);
            }
        } catch (err) {
            console.error("❌ Unexpected error deleting badge:", err);
        }
    };

    return (
        <Box display="flex" flexWrap="wrap" gap={1} mt={2}>
            {badges.map((badge) => (
                <Chip
                    key={badge.id}
                    label={badge.label}
                    onDelete={() => handleDelete(badge.id)}
                    deleteIcon={
                        <Tooltip title="Remove badge">
                            <DeleteIcon />
                        </Tooltip>
                    }
                    color="primary"
                    variant="outlined"
                />
            ))}
        </Box>
    );
}
