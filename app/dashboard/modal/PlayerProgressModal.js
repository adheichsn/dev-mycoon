"use client";

import { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import CircularProgress from "@mui/material/CircularProgress";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";

export default function PlayerProgressModal({ user, onClose }) {
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user) return;
        fetch(`/api/users/${user.id}/players`)
            .then((res) => res.json())
            .then((res) => setData(res.players || []))
            .finally(() => setLoading(false));
    }, [user]);

    return (
        <Dialog open={!!user} onClose={onClose} maxWidth="lg" fullWidth>
            <DialogTitle>Game Progress for: {user?.name}</DialogTitle>
            <DialogContent>
                {loading ? (
                    <div className="flex justify-center py-8">
                        <CircularProgress />
                    </div>
                ) : data.length === 0 ? (
                    <p className="text-sm text-gray-600">No game data found for this user.</p>
                ) : (
                    <Table>
                        <TableBody>
                            {data.map((item, idx) => (
                                <TableRow key={idx}>
                                    <TableCell>{item.game_stage_progress}</TableCell>
                                    <TableCell>{item.target_company_selected}</TableCell>
                                    <TableCell>{item.ivca_company_result}</TableCell>
                                    <TableCell>📊 P: {item.prospecting_and_profiling_score}</TableCell>
                                    <TableCell>R: {item.rapport_score}</TableCell>
                                    <TableCell>Pr: {item.probing_score}</TableCell>
                                    <TableCell>S: {item.solution_score}</TableCell>
                                    <TableCell>C: {item.objection_and_closing_score}</TableCell>
                                    <TableCell>{new Date(item.created_at).toLocaleString()}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </DialogContent>
        </Dialog>
    );
}
