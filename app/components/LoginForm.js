"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import IconButton from "@mui/material/IconButton";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import Link from "next/link";
import Image from "next/image";
import IntegrationNoticeDialog from "./ui/IntegrationNoticeDialog";

export default function LoginForm() {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [snack, setSnack] = useState({ open: false, type: "error", message: "" });
    const router = useRouter();

    // Check if token exists in localStorage and redirect
    useEffect(() => {
        const token = localStorage.getItem("accessToken");
        if (token) {
            router.push("/simulation");  // Redirect if user is already authenticated
        }
    }, [router]);

    const showSnackbar = (message, type) => {
        setSnack({ open: true, type, message });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        if (!username || !password) {
            showSnackbar("Username dan password wajib diisi", "error");
            setLoading(false);
            return;
        }

        try {
            const res = await fetch("/api/auth/sso-login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username, password }),
            });

            const data = await res.json();
            if (!res.ok || !data?.data?.token) {
                showSnackbar(data.message || "Login SSO gagal", "error");
                return;
            }

            const { token, email, name, nik, role = "user" } = data.data;

            // Save the token to localStorage
            localStorage.setItem("accessToken", token);

            // Call next-auth signIn
            await signIn("sso", {
                token,
                email,
                name,
                nik,
                role,
                redirect: false,
            });

            showSnackbar("Login berhasil. Mengarahkan...", "success");

            // Redirect user based on their role
            setTimeout(() => {
                router.push(role === "admin" ? "/dashboard" : "/simulation");
            }, 1000);

        } catch (err) {
            showSnackbar("Gagal login SSO: " + err.message, "error");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen w-full">
            <IntegrationNoticeDialog />
            <div className="relative w-full md:w-1/2 bg-white flex items-center justify-center px-6 overflow-hidden">
                <div className="absolute top-0 right-0 w-[900px] h-[900px] bg-no-repeat bg-contain bg-[url('/image/bg.png')] z-0 opacity-10" />

                <Snackbar
                    open={snack.open}
                    autoHideDuration={4000}
                    onClose={() => setSnack({ ...snack, open: false })}
                    anchorOrigin={{ vertical: "top", horizontal: "center" }}
                >
                    <Alert
                        severity={snack.type}
                        onClose={() => setSnack({ ...snack, open: false })}
                        sx={{ width: "100%" }}
                    >
                        {snack.message}
                    </Alert>
                </Snackbar>

                <form onSubmit={handleSubmit} className="relative z-10 w-full max-w-sm">
                    <div className="flex justify-center mb-6">
                        <Link href="/">
                            <Image src="/logo/Mycoon.png" alt="Logo" width={300} height={100} />
                        </Link>
                    </div>

                    <h2 className="text-2xl font-semibold text-gray-800 text-center mb-2">Selamat Datang!</h2>
                    <p className="text-sm text-gray-500 text-center mb-6">
                        Akses myCoon untuk meningkatkan skill consultative selling
                    </p>

                    <TextField
                        label="Email atau NIK"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                        fullWidth
                        margin="normal"
                        placeholder="Masukkan Email atau NIK"
                    />

                    <TextField
                        label="Kata Sandi"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        fullWidth
                        margin="normal"
                        placeholder="Kata Sandi"
                        InputProps={{
                            endAdornment: (
                                <InputAdornment position="end">
                                    <IconButton onClick={() => setShowPassword(!showPassword)} edge="end">
                                        {showPassword ? <VisibilityOff /> : <Visibility />}
                                    </IconButton>
                                </InputAdornment>
                            ),
                        }}
                    />

                    <div className="flex items-center justify-end text-sm mt-2 mb-6">
                        <Link href="https://mydigilearn.id/auth/forgot-password" target="_blank" className="text-red-600 hover:underline">
                            Lupa Kata Sandi?
                        </Link>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 transition duration-200 font-semibold"
                    >
                        {loading ? "Memproses..." : "Masuk"}
                    </button>

                    <p className="text-sm text-center text-gray-500 mt-6">
                        Belum punya akun?{" "}
                        <Link href="https://mydigilearn.id/auth/register" target="_blank" className="text-red-600 font-medium hover:underline">
                            Buat Akun
                        </Link>
                    </p>

                    <p className="text-xs text-center text-gray-400 mt-8">
                        © 2025 smarteye.id x marshall. All Rights Reserved.
                    </p>
                </form>
            </div>

            <div className="hidden md:flex w-1/2 bg-cover bg-center bg-[url('/image/bg-merah.png')] text-white relative items-center justify-center">
                <div className="flex flex-col items-center text-center px-8">
                    <h2 className="text-2xl font-semibold mb-6">Game On - Skill Up</h2>
                    <Image src="/image/mycoon-laptop.png" alt="Raccoon Mascot" width={500} height={500} className="max-w-full h-auto" />
                </div>
            </div>
        </div>
    );
}
