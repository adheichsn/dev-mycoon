"use client";

import { useEffect, useState } from "react";
import { Alert, AlertTitle, Collapse, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

export default function ScoreSyncCard({ info, onClose }) {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (info) {
            setOpen(true);
            const t = setTimeout(() => setOpen(false), 7000);
            return () => clearTimeout(t);
        }
    }, [info]);

    if (!info) return null;

    return (
        <div
            style={{
                position: "fixed",
                bottom: 20,
                right: 20,
                zIndex: 9999,
                maxWidth: 360,
            }}
        >
            <Collapse in={open}>
                <Alert
                    severity={info.ok ? "success" : "error"}
                    action={
                        <IconButton
                            aria-label="close"
                            color="inherit"
                            size="small"
                            onClick={() => {
                                setOpen(false);
                                onClose?.();
                            }}
                        >
                            <CloseIcon fontSize="inherit" />
                        </IconButton>
                    }
                >
                    <AlertTitle>{info.ok ? "Sinkronisasi Berhasil" : "Gagal Sinkronisasi"}</AlertTitle>
                    {info.message}
                    <br />
                    <small style={{ opacity: 0.7 }}>{info.time}</small>
                </Alert>
            </Collapse>
        </div>
    );
}
