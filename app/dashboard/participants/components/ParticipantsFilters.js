"use client";

import { useState, useEffect } from "react";
import {
    TextField,
    Button,
    Stack,
    FormControlLabel,
    Checkbox,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
} from "@mui/material";

export default function ParticipantsFilters({ value, onChange, onSubmit }) {
    // default: baseOnly = true biar kolom tidak "meledak" karena subtag
    const [local, setLocal] = useState({
        externalRole: "",
        elearnType: "",
        eventTag: "",
        elearnId: "",
        q: "",
        agg: "latest", // latest | best
        baseOnly: true,
        ...(value || {}),
    });

    // keep local in sync when initial value changes
    useEffect(() => {
        setLocal((s) => ({ ...s, ...(value || {}) }));
    }, [value]);

    const update = (k) => (e) => setLocal((s) => ({ ...s, [k]: e.target.value }));
    const updateBool = (k) => (e) => setLocal((s) => ({ ...s, [k]: !!e.target.checked }));

    const submit = (e) => {
        e.preventDefault();
        onChange?.(local);
        onSubmit?.();
    };

    return (
        <form onSubmit={submit}>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems="center" useFlexGap flexWrap="wrap">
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
                    label="elearnId (opsional)"
                    size="small"
                    value={local.elearnId || ""}
                    onChange={update("elearnId")}
                />
                <TextField
                    label="search name/email"
                    size="small"
                    value={local.q || ""}
                    onChange={update("q")}
                />

                <FormControl size="small" sx={{ minWidth: 140 }}>
                    <InputLabel id="agg-label">Aggregation</InputLabel>
                    <Select
                        labelId="agg-label"
                        label="Aggregation"
                        value={local.agg || "latest"}
                        onChange={update("agg")}
                    >
                        <MenuItem value="latest">Latest</MenuItem>
                        <MenuItem value="best">Best</MenuItem>
                    </Select>
                </FormControl>

                <FormControlLabel
                    control={
                        <Checkbox
                            checked={!!local.baseOnly}
                            onChange={updateBool("baseOnly")}
                        />
                    }
                    label="Hide subtags (baseOnly)"
                />

                <Button type="submit" variant="contained">Filter</Button>
            </Stack>
        </form>
    );
}
