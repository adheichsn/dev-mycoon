"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn, getSession } from "next-auth/react";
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
    const [message, setMessage] = useState("");
    const [type, setType] = useState("error");
    const [open, setOpen] = useState(false);
    const [loginMethod, setLoginMethod] = useState("sso");

    const router = useRouter();

    // Helper untuk menunggu session aktif
    const waitForSession = async (maxTries = 10, interval = 300) => {
        for (let i = 0; i < maxTries; i++) {
            const session = await getSession();
            if (session?.user) return session;
            await new Promise((resolve) => setTimeout(resolve, interval));
        }
        return null;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        if (!username || !password) {
            setMessage("Semua field wajib diisi");
            setType("error");
            setOpen(true);
            setLoading(false);
            return;
        }

        const endpoint = loginMethod === "sso" ? "/api/auth/sso-login" : "/api/auth/login";

        try {
            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: loginMethod === "sso" ? username : undefined,
                    email: loginMethod === "local" ? username : undefined,
                    password,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setMessage(data.message || "Gagal login");
                setType("error");
                setOpen(true);
                return;
            }

            const token = data.token || data.data?.token;

            if (!token) {
                setMessage("Login sukses tapi token tidak ditemukan");
                setType("error");
                setOpen(true);
                return;
            }

            localStorage.setItem("accessToken", token);
            if (loginMethod === "sso") {
                await signIn("sso", {
                    token,
                    email: data.data?.email,
                    name: data.data?.name,
                    nik: data.data?.nik,
                    role: data.data?.role,
                    redirect: false,
                });
            } else {
                await signIn("credentials", {
                    token,
                    email: username,
                    password,
                    redirect: false,
                });
            }

            const session = await waitForSession();
            if (!session?.user) {
                setMessage("Login berhasil tapi session belum aktif");
                setType("error");
                setOpen(true);
                return;
            }

            setMessage("Login berhasil. Mengarahkan...");
            setType("success");
            setOpen(true);

            setTimeout(() => {
                window.location.href = session.user.role === "admin" ? "/dashboard" : "/simulation";
            }, 1000);
        } catch (err) {
            setMessage("Gagal login: " + err.message);
            setType("error");
            setOpen(true);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen w-full">
            <IntegrationNoticeDialog />
            <div className="relative w-full md:w-1/2 bg-white flex items-center justify-center px-6 overflow-hidden">
                <div className="absolute top-0 right-0 w-[900px] h-[900px] bg-no-repeat bg-contain bg-[url('/image/bg.png')] z-0 opacity-10" />

                {/* Snackbar di paling atas */}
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

                    <div className="mb-4 flex justify-center gap-2">
                        <button
                            type="button"
                            onClick={() => setLoginMethod("sso")}
                            className={`px-4 py-2 rounded ${loginMethod === "sso" ? "bg-red-600 text-white" : "bg-gray-200 text-gray-700"}`}
                        >
                            SSO
                        </button>
                        <button
                            type="button"
                            onClick={() => setLoginMethod("local")}
                            className={`px-4 py-2 rounded ${loginMethod === "local" ? "bg-red-600 text-white" : "bg-gray-200 text-gray-700"}`}
                        >
                            Email
                        </button>
                    </div>

                    {loginMethod === "sso" ? (
                        <TextField
                            label="NIK/Email"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            required
                            fullWidth
                            margin="normal"
                            placeholder="Masukkan NIK/Email"
                        />
                    ) : (
                        <TextField
                            label="Email"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            required
                            fullWidth
                            margin="normal"
                            placeholder="Masukkan Email"
                            type="email"
                        />
                    )}

                    <TextField
                        label="Kata Sandi"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        fullWidth
                        margin="normal"
                        placeholder="Kata Sandi"
                        autoComplete="current-password"
                        name="password"
                        InputProps={{
                            endAdornment: (
                                <InputAdornment position="end">
                                    <IconButton onClick={() => setShowPassword(!showPassword)} edge="end">
                                        {showPassword ? <Visibility /> : <VisibilityOff />}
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
                        className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 transition duration-200 font-semibold flex items-center justify-center"
                    >
                        {loading && (
                            <svg
                                className="animate-spin h-5 w-5 mr-2 text-white"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                            >
                                <circle
                                    className="opacity-25"
                                    cx="12"
                                    cy="12"
                                    r="10"
                                    stroke="currentColor"
                                    strokeWidth="4"
                                />
                                <path
                                    className="opacity-75"
                                    fill="currentColor"
                                    d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                                />
                            </svg>
                        )}
                        {loading ? "Memproses..." : "Masuk"}
                    </button>

                    {loginMethod === "local" && (
                        <p className="text-sm text-center text-gray-500 mt-6">
                            Belum punya akun?{" "}
                            <Link
                                href="/pages/register"
                                target="_blank"
                                className="text-red-600 font-medium hover:underline"
                            >
                                Buat Akun
                            </Link>
                        </p>
                    )}

                    {loginMethod === "sso" && (
                        <p className="text-sm text-center text-gray-500 mt-6">
                            Hubungi admin untuk mendapatkan akses akun Telkom SSO.
                        </p>
                    )}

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
