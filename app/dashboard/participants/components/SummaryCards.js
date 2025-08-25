"use client";

import { Card, CardContent, Typography, Chip, Stack } from "@mui/material";

export default function SummaryCards({ title, items }) {
    return (
        <Card variant="outlined">
            <CardContent>
                <Typography variant="subtitle2" gutterBottom>{title}</Typography>
                <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                    {(items || []).map((it) => (
                        <Chip key={`${title}-${it.label}`} label={`${it.label}: ${it.total}`} />
                    ))}
                    {(!items || items.length === 0) && (
                        <Typography variant="caption" color="text.secondary">No data</Typography>
                    )}
                </Stack>
            </CardContent>
        </Card>
    );
}
