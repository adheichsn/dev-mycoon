"use client";

import {
    Table, TableHead, TableBody, TableRow, TableCell, Paper, Chip, TableContainer,
} from "@mui/material";

function fmt(d) {
    if (!d) return "-";
    return new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
    }).format(new Date(d));
}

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
                        <TableCell>E-learning</TableCell>
                        <TableCell>Pretest</TableCell>
                        <TableCell>Materi</TableCell>
                        <TableCell>Posttest</TableCell>
                        <TableCell>Last Seen</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {(rows || []).map((r) => (
                        <TableRow key={`${r.id}-${r.elearning_id ?? "none"}`}>
                            <TableCell>{r.name}</TableCell>
                            <TableCell>{r.email}</TableCell>
                            <TableCell>{r.app_role}</TableCell>
                            <TableCell>{r.external_role ? <Chip label={r.external_role} size="small" /> : "-"}</TableCell>

                            <TableCell>
                                {r.elearning_type && <Chip label={r.elearning_type} size="small" sx={{ mr: 0.5 }} />}
                                {r.elearning_id && <Chip label={`ID:${r.elearning_id}`} size="small" />}
                            </TableCell>

                            <TableCell>{fmt(r.pretest_at)}</TableCell>
                            <TableCell>{fmt(r.materi_at)}</TableCell>
                            <TableCell>{fmt(r.posttest_at)}</TableCell>

                            <TableCell>{r.event_tag ? <Chip label={r.event_tag} size="small" /> : "-"}</TableCell>
                            <TableCell>{fmt(r.last_seen)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}
