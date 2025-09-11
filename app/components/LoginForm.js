"use client";

import { useState } from "react";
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
    const [mode, setMode] = useState("sso"); // "sso" | "email"
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [type, setType] = useState("error");
    const [open, setOpen] = useState(false);

    const waitForSession = async (maxTries = 10, interval = 300) => {
        for (let i = 0; i < maxTries; i++) {
            const session = await getSession();
            if (session?.user) return session;
            await new Promise((r) => setTimeout(r, interval));
        }
        return null;
    };

    const looksLikeEmail = (s) => /\S+@\S+\.\S+/.test(String(s || ""));
    const looksLikeNik = (s) => /^[0-9]+$/.test(String(s || ""));

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (loading) return;
        setLoading(true);

        const userIn = String(username || "").trim();
        if (!userIn || !password) {
            setMessage("Username/NIK/Email dan password wajib diisi");
            setType("error");
            setOpen(true);
            setLoading(false);
            return;
        }

        try {
            if (mode === "sso") {
                // siapkan payload identifier yang benar
                const payload = { password };
                if (looksLikeEmail(userIn)) payload.email = userIn;
                else if (looksLikeNik(userIn)) payload.nik = userIn;
                else payload.username = userIn;

                // fetch dengan timeout 20s
                const controller = new AbortController();
                const killer = setTimeout(() => controller.abort(), 20000);

                const res = await fetch("/api/auth/sso-login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                    signal: controller.signal,
                });

                clearTimeout(killer);

                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    const msg =
                        data?.message ||
                        (res.status >= 500
                            ? "Layanan SSO sedang lambat/tidak tersedia. Coba lagi."
                            : "Login SSO gagal");
                    setMessage(msg);
                    setType("error");
                    setOpen(true);
                    return;
                }

                const { token, email, name, nik, role = "user" } = data?.data || {};
                if (!token) {
                    setMessage("Login SSO sukses tapi token tidak ada");
                    setType("error");
                    setOpen(true);
                    return;
                }

                await signIn("sso", {
                    token,
                    email,
                    name,
                    nik,
                    role,
                    redirect: true,
                    callbackUrl: "/simulation",
                });
                return;
            }

            // mode "email" (login lokal via NextAuth)
            const res = await signIn("credentials", {
                email: userIn, // bisa email/NIK (dicek di NextAuth)
                password,
                redirect: true,
                callbackUrl: "/simulation",
            });

            if (res?.error) {
                setMessage(res.error || "Login gagal");
                setType("error");
                setOpen(true);
                return;
            }
        } catch (err) {
            const isAbort = err?.name === "AbortError";
            setMessage(
                isAbort
                    ? "Permintaan kedaluwarsa (timeout). Coba lagi sebentar."
                    : "Gagal login: " + (err?.message || "unknown")
            );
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

                    <h2 className="text-2xl font-semibold text-gray-800 text-center mb-2">
                        Selamat Datang!
                    </h2>
                    <p className="text-sm text-gray-500 text-center mb-6">
                        Akses myCoon untuk meningkatkan skill consultative selling
                    </p>

                    {/* Toggle SSO / Email */}
                    <div className="flex justify-center gap-2 mb-3">
                        <button
                            type="button"
                            className={`px-4 py-1 rounded ${mode === "sso" ? "bg-red-600 text-white" : "bg-gray-200"
                                }`}
                            onClick={() => setMode("sso")}
                            disabled={loading}
                        >
                            Telkom / myDigiLearn
                        </button>
                        <button
                            type="button"
                            className={`px-4 py-1 rounded ${mode === "email" ? "bg-red-600 text-white" : "bg-gray-200"
                                }`}
                            onClick={() => setMode("email")}
                            disabled={loading}
                        >
                            Akun GBL
                        </button>
                    </div>

                    <TextField
                        label={mode === "sso" ? "Email/NIK Telkom" : "Email GBL"}
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                        fullWidth
                        margin="normal"
                        placeholder={mode === "sso" ? "Masukkan NIK/Email Telkom" : "Masukkan Email GBL"}
                        disabled={loading}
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
                        autoComplete="current-password"
                        name="password"
                        disabled={loading}
                        InputProps={{
                            endAdornment: (
                                <InputAdornment position="end">
                                    <IconButton onClick={() => setShowPassword(!showPassword)} edge="end" disabled={loading}>
                                        {showPassword ? <Visibility /> : <VisibilityOff />}
                                    </IconButton>
                                </InputAdornment>
                            ),
                        }}
                    />

                    <div className="flex items-center justify-end text-sm mt-2 mb-6">
                        <Link
                            href="https://mydigilearn.id/auth/forgot-password"
                            target="_blank"
                            className="text-red-600 hover:underline"
                        >
                            Lupa Kata Sandi?
                        </Link>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 transition duration-200 font-semibold flex items-center justify-center disabled:opacity-70"
                    >
                        {loading ? "Memproses..." : "Masuk"}
                    </button>

                    {mode === "sso" && (
                        <p className="text-sm text-center text-gray-500 mt-6">
                            Bila tidak mempunyai akun harap hubungi tim myDigiLearn.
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
                    <Image
                        src="/image/mycoon-laptop.png"
                        alt="Raccoon Mascot"
                        width={500}
                        height={500}
                        className="max-w-full h-auto"
                    />
                </div>
            </div>
        </div>
    );
}
