"use client";

import {
    Table, TableHead, TableBody, TableRow, TableCell, Paper, Chip, TableContainer,
} from "@mui/material";

export default function ParticipantsTable({ rows }) {
    return (
        <TableContainer component={Paper} variant="outlined">
            <Table size="small">
                <TableHead>
                    <TableRow>
                        <TableCell>Nama</TableCell>
                        <TableCell>Email</TableCell>
                        <TableCell>App Role</TableCell>
                        <TableCell>External Role</TableCell>
                        <TableCell>Event Tag</TableCell>
                        <TableCell>E-learning</TableCell>
                        <TableCell>Last Seen</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {(rows || []).map((r) => (
                        <TableRow key={r.id}>
                            <TableCell>{r.name}</TableCell>
                            <TableCell>{r.email}</TableCell>
                            <TableCell>{r.app_role}</TableCell>
                            <TableCell>{r.external_role ? <Chip label={r.external_role} size="small" /> : "-"}</TableCell>
                            <TableCell>{r.event_tag ? <Chip label={r.event_tag} size="small" /> : "-"}</TableCell>
                            <TableCell>
                                {r.elearning_type && <Chip label={r.elearning_type} size="small" sx={{ mr: 0.5 }} />}
                                {r.elearning_id && <Chip label={`ID:${r.elearning_id}`} size="small" />}
                            </TableCell>
                            <TableCell>{new Date(r.last_seen).toLocaleString()}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}
