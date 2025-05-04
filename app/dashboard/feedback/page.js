"use client";

import { useEffect, useState } from "react";
import {
    Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, Paper, Typography, Box
} from "@mui/material";
import StarIcon from "@mui/icons-material/Star";
import { getSession } from "next-auth/react";

export default function FeedbackPage() {
    const [feedbacks, setFeedbacks] = useState([]);

    useEffect(() => {
        const fetchFeedbacks = async () => {
            const session = await getSession();
            const token = session?.token;

            const res = await fetch("/api/feedback", {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            const data = await res.json();
            if (res.ok && Array.isArray(data.feedback)) {
                setFeedbacks(data.feedback);
            } else {
                console.error("❌ Failed to load feedback:", data.error);
            }
        };

        fetchFeedbacks();
    }, []);

    return (
        <Box>
            <Typography variant="h5" fontWeight="bold" gutterBottom>
                User Feedback
            </Typography>
            <TableContainer component={Paper}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Name</TableCell>
                            <TableCell>Email</TableCell>
                            <TableCell>Rating</TableCell>
                            <TableCell>Message</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {feedbacks.map((f) => (
                            <TableRow key={f.id}>
                                <TableCell>{f.name}</TableCell>
                                <TableCell>{f.email}</TableCell>
                                <TableCell>
                                    {[...Array(f.rating)].map((_, i) => (
                                        <StarIcon key={i} fontSize="small" color="warning" />
                                    ))}
                                </TableCell>
                                <TableCell>{f.message}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Box>
    );
}
