"use client";

import { useState } from "react";
import { TextField, Button, Stack } from "@mui/material";

export default function ParticipantsFilters({ value, onChange, onSubmit }) {
    const [local, setLocal] = useState(value || {});

    const update = (k) => (e) => setLocal((s) => ({ ...s, [k]: e.target.value }));

    const submit = (e) => {
        e.preventDefault();
        onChange?.(local);
        onSubmit?.();
    };

    return (
        <form onSubmit={submit}>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
                <TextField
                    label="externalRole (e.g. digistar)"
                    size="small"
                    value={local.externalRole || ""}
                    onChange={update("externalRole")}
                />
                <TextField
                    label="elearnType (e.g. course)"
                    size="small"
                    value={local.elearnType || ""}
                    onChange={update("elearnType")}
                />
                <TextField
                    label="eventTag (e.g. pretest-digistar)"
                    size="small"
                    value={local.eventTag || ""}
                    onChange={update("eventTag")}
                />
                <TextField
                    label="search name/email"
                    size="small"
                    value={local.q || ""}
                    onChange={update("q")}
                />
                <Button type="submit" variant="contained">Filter</Button>
            </Stack>
        </form>
    );
}
