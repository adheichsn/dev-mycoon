"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import { Visibility, VisibilityOff } from "@mui/icons-material";

export default function ResetPasswordPage() {
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [type, setType] = useState("success");
    const [open, setOpen] = useState(false);
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);

    const searchParams = useSearchParams();
    const token = searchParams.get("token");
    const router = useRouter();

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!token) {
            setMessage("Token tidak ditemukan. Silakan buka link dari email reset Anda.");
            setType("error");
            setOpen(true);
            return;
        }

        if (password.length < 8) {
            setMessage("Password must be at least 8 characters.");
            setType("error");
            setOpen(true);
            return;
        }

        if (password !== confirmPassword) {
            setMessage("Passwords do not match.");
            setType("error");
            setOpen(true);
            return;
        }

        setLoading(true);
        try {
            const res = await fetch("/api/auth/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, password }),
            });

            const data = await res.json();
            setMessage(data.message);
            setType(res.ok ? "success" : "error");
            setOpen(true);

            if (res.ok) {
                setTimeout(() => {
                    router.push("/pages/login");
                }, 2500);
            }
        } catch (err) {
            setMessage("Terjadi kesalahan saat mengirim permintaan.");
            setType("error");
            setOpen(true);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
            <Snackbar
                open={open}
                autoHideDuration={4000}
                onClose={() => setOpen(false)}
                anchorOrigin={{ vertical: "top", horizontal: "center" }}
            >
                <Alert onClose={() => setOpen(false)} severity={type} sx={{ width: "100%" }}>
                    {message}
                </Alert>
            </Snackbar>

            <form onSubmit={handleSubmit} className="bg-white p-8 rounded shadow-md w-full max-w-md">
                <h2 className="text-2xl font-bold text-center text-gray-800">Reset Password</h2>
                <p className="text-center text-gray-800 mb-6">Create Your New Password</p>

                <TextField
                    label="New Password"
                    variant="outlined"
                    type={passwordVisible ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    fullWidth
                    required
                    margin="normal"
                    InputProps={{
                        endAdornment: (
                            <InputAdornment position="end">
                                <IconButton
                                    onClick={() => setPasswordVisible(!passwordVisible)}
                                    edge="end"
                                >
                                    {passwordVisible ? <VisibilityOff /> : <Visibility />}
                                </IconButton>
                            </InputAdornment>
                        ),
                    }}
                />

                <TextField
                    label="Confirm Password"
                    variant="outlined"
                    type={confirmPasswordVisible ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    fullWidth
                    required
                    margin="normal"
                    InputProps={{
                        endAdornment: (
                            <InputAdornment position="end">
                                <IconButton
                                    onClick={() => setConfirmPasswordVisible(!confirmPasswordVisible)}
                                    edge="end"
                                >
                                    {confirmPasswordVisible ? <VisibilityOff /> : <Visibility />}
                                </IconButton>
                            </InputAdornment>
                        ),
                    }}
                />

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 transition duration-200 font-semibold mt-4"
                >
                    {loading ? "Updating..." : "Reset Password"}
                </button>
            </form>
        </div>
    );
}
