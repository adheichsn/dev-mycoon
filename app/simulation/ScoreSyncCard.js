"use client";

import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import CloseIcon from "@mui/icons-material/Close";

export default function ScoreSyncCard({
    lastScore,
    pushed,
    pushedAt,
    pushResponse,
    onRetry,
    onClose,
}) {
    const success = pushed === true;

    return (
        <Card
            sx={{
                maxWidth: 400,
                borderRadius: 2,
                boxShadow: 4,
                position: "absolute",
                right: 16,
                bottom: 16,
                backgroundColor: "#fff",
                zIndex: 1000,
                paddingX: 0,
            }}
        >
            {/* tombol minimize (X) */}
            <IconButton
                size="small"
                onClick={onClose}
                sx={{
                    position: "absolute",
                    right: 8,
                    top: 8,
                    color: "text.secondary",
                }}
                aria-label="Minimize status"
            >
                <CloseIcon fontSize="small" />
            </IconButton>

            <CardContent sx={{ pb: 2, pt: 2 }}>
                <Typography
                    variant="h6"
                    sx={{
                        fontWeight: 600,
                        fontSize: "1rem",
                        mb: 1.5,
                        pr: 4, // biar judul gak ketiban tombol X
                    }}
                >
                    Status Sinkronisasi Skor
                </Typography>

                <Typography variant="body1" sx={{ mb: 1 }}>
                    Skor Terakhir:{" "}
                    <strong>
                        {Number.isFinite(lastScore) ? Number(lastScore) : "-"}
                    </strong>
                </Typography>

                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        mb: 1,
                        gap: 1,
                        flexWrap: "wrap",
                    }}
                >
                    <Chip
                        color={success ? "success" : "warning"}
                        icon={
                            success ? (
                                <CheckCircleOutlineIcon />
                            ) : (
                                <ErrorOutlineIcon />
                            )
                        }
                        label={
                            success
                                ? "Terkirim ke MyDigiLearn"
                                : "Belum terkirim / pending"
                        }
                        sx={{ fontWeight: 500, maxWidth: "100%" }}
                    />
                </Box>

                {pushedAt && (
                    <Typography
                        variant="caption"
                        sx={{ display: "block", mb: 1, lineHeight: 1.4 }}
                    >
                        Terakhir dicoba:{" "}
                        {String(pushedAt).replace(/^"|"$/g, "")}
                    </Typography>
                )}

                {pushResponse?.message && (
                    <Typography
                        variant="caption"
                        sx={{
                            display: "block",
                            color: "text.secondary",
                            mb: 2,
                            lineHeight: 1.4,
                            wordBreak: "break-word",
                        }}
                    >
                        Respon server: {pushResponse.message}
                    </Typography>
                )}

                {!success && (
                    <Button
                        variant="contained"
                        size="small"
                        onClick={onRetry}
                        sx={{ textTransform: "none", fontWeight: 600 }}
                    >
                        KIRIM ULANG KE MDL
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}
