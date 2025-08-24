"use client";
import {
    Table, TableHead, TableBody, TableRow, TableCell, Paper, Chip, TableContainer,
} from "@mui/material";

function fmtDate(d) {
    if (!d) return "-";
    return new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
    }).format(new Date(d));
}
function fmtScore(s) {
    if (s == null) return "-";
    const n = Number(s);
    return Number.isInteger(n) ? n.toString() : n.toFixed(2);
}

export default function ParticipantsTable({ rows }) {
    // 1) daftar tag unik
    const uniqueTags = Array.from(
        new Set((rows || []).map(r => r.event_tag).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    // 2) group per (user_id, elearning_id)
    const grouped = new Map();
    for (const r of (rows || [])) {
        const key = `${r.user_id || r.id}-${r.elearning_id || "none"}`;
        if (!grouped.has(key)) {
            grouped.set(key, {
                user_id: r.user_id || r.id,
                name: r.name,
                email: r.email,
                app_role: r.app_role,
                external_role: r.external_role,
                elearning_id: r.elearning_id,
                elearning_type: r.elearning_type,
                last_seen: r.last_seen,
                tagScores: {},
            });
        }
        const slot = grouped.get(key);

        // pertahankan last_seen terbaru
        if (r.last_seen && (!slot.last_seen || new Date(r.last_seen) > new Date(slot.last_seen))) {
            slot.last_seen = r.last_seen;
        }

        // pilih entri untuk setiap tag:
        // - prefer yang punya score != null
        // - kalau sama2 punya/ga punya score, pilih created_at paling baru
        if (r.event_tag) {
            const createdAt = r.last_seen || r.created_at || null;
            const candidate = { score: r.score, created_at: createdAt };
            const prev = slot.tagScores[r.event_tag];

            if (!prev) {
                slot.tagScores[r.event_tag] = candidate;
            } else {
                const prevHas = prev.score != null;
                const candHas = candidate.score != null;
                if (candHas && !prevHas) {
                    slot.tagScores[r.event_tag] = candidate;
                } else if (candHas === prevHas) {
                    const prevT = prev.created_at ? new Date(prev.created_at).getTime() : 0;
                    const candT = candidate.created_at ? new Date(candidate.created_at).getTime() : 0;
                    if (candT > prevT) slot.tagScores[r.event_tag] = candidate;
                }
                // kalau prev sudah punya score & candidate tidak, biarkan prev
            }
        }
    }

    const groupedRows = Array.from(grouped.values());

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
                        {uniqueTags.map(tag => (
                            <TableCell key={tag}>{tag}</TableCell>
                        ))}
                        <TableCell>Last Seen</TableCell>
                    </TableRow>
                </TableHead>

                <TableBody>
                    {groupedRows.map((r) => (
                        <TableRow key={`${r.user_id}-${r.elearning_id ?? "none"}`}>
                            <TableCell>{r.name}</TableCell>
                            <TableCell>{r.email}</TableCell>
                            <TableCell>{r.app_role}</TableCell>
                            <TableCell>
                                {r.external_role ? <Chip label={r.external_role} size="small" /> : "-"}
                            </TableCell>

                            <TableCell>
                                {r.elearning_type && <Chip label={r.elearning_type} size="small" sx={{ mr: .5 }} />}
                                {r.elearning_id && <Chip label={`ID:${r.elearning_id}`} size="small" />}
                            </TableCell>

                            {uniqueTags.map(tag => {
                                const ev = r.tagScores[tag];
                                return (
                                    <TableCell key={tag}>
                                        {ev ? (
                                            <>
                                                <Chip label={`Score: ${fmtScore(ev.score)}`} size="small" sx={{ mr: .5 }} />
                                                <span>{fmtDate(ev.created_at)}</span>
                                            </>
                                        ) : "-"}
                                    </TableCell>
                                );
                            })}

                            <TableCell>{fmtDate(r.last_seen)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}
