import { useEffect, useState } from "react";
import { getSession } from "next-auth/react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import Slide from "@mui/material/Slide";
import Link from "next/link";

const Transition = (props) => {
    return <Slide direction="down" {...props} />;
};

export default function IntegrationNoticeDialog() {
    const [open, setOpen] = useState(false);
    const [dontShowAgain, setDontShowAgain] = useState(false);

    useEffect(() => {
        const checkSessionAndPreference = async () => {
            const session = await getSession();
            const hidden = localStorage.getItem("hideIntegrationNotice") === "true";

            if (!session && !hidden) {
                setOpen(true);
            }
        };

        checkSessionAndPreference();
    }, []);

    const handleClose = () => {
        if (dontShowAgain) {
            localStorage.setItem("hideIntegrationNotice", "true");
        }
        setOpen(false);
    };

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            TransitionComponent={Transition}
            keepMounted
        >
            <DialogTitle sx={{ fontWeight: "bold" }}>
                🔔 Pengumuman Integrasi Akun
            </DialogTitle>

            <DialogContent dividers>
                <Typography gutterBottom sx={{ mb: 1 }}>
                    Kami informasikan bahwa sistem ini kini terintegrasi dengan platform{" "}
                    <strong>
                        <Link
                            href="https://mydigilearn.id"
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: "#d32f2f" }}
                        >
                            myDigiLearn
                        </Link>
                    </strong>
                    .
                </Typography>
                <Typography gutterBottom sx={{ mb: 1 }}>
                    Dengan integrasi ini, Anda bisa menggunakan akun myDigiLearn untuk
                    login ke sistem kami.
                </Typography>
                <Typography gutterBottom>
                    Bagi pengguna yang belum memiliki akun di <strong className="text-red-700">myDigiLearn</strong> silahkan registrasi, Anda tetap
                    dapat login menggunakan akun myDigiLearn atau apabila ingin membuat akun baru khusus untuk <strong className="text-red-700">Game-Based Learning</strong>, 
                    silahkan daftar <Link href="/pages/register" target="_blank" className="text-blue-700 font-bold">disini.</Link>
                </Typography>

                <FormControlLabel
                    control={
                        <Checkbox
                            checked={dontShowAgain}
                            onChange={(e) => setDontShowAgain(e.target.checked)}
                            color="primary"
                        />
                    }
                    label="Jangan tampilkan lagi"
                    sx={{ mt: 2 }}
                />
            </DialogContent>

            <DialogActions>
                <Button onClick={handleClose} variant="contained" color="error">
                    Tutup
                </Button>
            </DialogActions>
        </Dialog>
    );
}
