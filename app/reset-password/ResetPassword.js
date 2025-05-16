"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import { Visibility, VisibilityOff } from "@mui/icons-material";

export default function ResetPasswordForm() {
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
            setMessage("Token tidak ditemukan.");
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
                setTimeout(() => router.push("/pages/login"), 2500);
            }
        } catch (err) {
            setMessage("Terjadi kesalahan.");
            setType("error");
            setOpen(true);
        } finally {
            setLoading(false);
        }
    };

    function getPasswordStrength(password) {
        let strength = 0;
        if (password.length >= 8) strength++;
        if (/[A-Z]/.test(password)) strength++;
        if (/[0-9]/.test(password)) strength++;
        if (/[^A-Za-z0-9]/.test(password)) strength++;

        if (strength <= 1) return { label: "Weak", color: "text-red-500" };
        if (strength === 2 || strength === 3) return { label: "Medium", color: "text-yellow-500" };
        return { label: "Strong", color: "text-green-600" };
    }

    return (
        <div className="min-h-screen flex items-center justify-center px-4">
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
                <p className="text-sm text-gray-600 text-center mb-6">
                    Silakan buat kata sandi baru Anda. Kata sandi harus minimal 8 karakter dan cocok dengan konfirmasi di bawah.
                </p>

                {/* New Password */}
                <TextField
                    label="New Password"
                    variant="outlined"
                    type={passwordVisible ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    fullWidth
                    required
                    margin="normal"
                    InputProps={{
                        endAdornment: (
                            <InputAdornment position="end">
                                <IconButton onClick={() => setPasswordVisible(!passwordVisible)} edge="end">
                                    {passwordVisible ? <VisibilityOff /> : <Visibility />}
                                </IconButton>
                            </InputAdornment>
                        ),
                    }}
                />
                {password && (
                    <p className={`text-sm mt-1 ${getPasswordStrength(password).color}`}>
                        Password Strength: <strong>{getPasswordStrength(password).label}</strong>
                    </p>
                )}

                {/* Confirm Password */}
                <TextField
                    label="Confirm Password"
                    variant="outlined"
                    type={confirmPasswordVisible ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    fullWidth
                    required
                    margin="normal"
                    InputProps={{
                        endAdornment: (
                            <InputAdornment position="end">
                                <IconButton onClick={() => setConfirmPasswordVisible(!confirmPasswordVisible)} edge="end">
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
