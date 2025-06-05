"use client";

import { useState, useEffect } from "react";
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
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [username, setUsername] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [type, setType] = useState("error");
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState("email");

    const router = useRouter();

    useEffect(() => {
        const savedEmail = localStorage.getItem("rememberedEmail");
        const remember = localStorage.getItem("rememberMe") === "true";
        if (remember && savedEmail) {
            setEmail(savedEmail);
            setRememberMe(true);
        }
    }, []);

    const waitUntilSessionExists = async (maxTries = 10, delay = 300) => {
        for (let i = 0; i < maxTries; i++) {
            const session = await getSession();
            if (session?.user?.role) return session;
            await new Promise((resolve) => setTimeout(resolve, delay));
        }
        return null;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        if (mode === "email") {
            const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
            if (!isValidEmail) {
                setMessage("Format email tidak valid.");
                setType("error");
                setOpen(true);
                setLoading(false);
                return;
            }

            const res = await signIn("credentials", {
                redirect: false,
                email,
                password,
            });

            if (res?.error) {
                setMessage(res.error);
                setType("error");
                setOpen(true);
                setLoading(false);
                return;
            }

            const session = await waitUntilSessionExists();
            if (session?.user?.token) {
                localStorage.setItem("accessToken", session.user.token);
            }
            const role = session?.user?.role;
            if (role) {
                router.push(role === "admin" ? "/dashboard" : "/simulation");
            } else {
                setMessage("Gagal mengambil sesi.");
                setType("error");
                setOpen(true);
            }
        }
        else { // mode SSO
            if (!username || !password) {
                setMessage("Username dan password wajib diisi");
                setType("error");
                setOpen(true);
                setLoading(false);
                return;
            }

            try {
                // POST ke /api/auth/sso-login
                const res = await fetch("/api/auth/sso-login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        username,
                        password,
                    }),
                });

                const data = await res.json();

                if (!res.ok) {
                    setMessage(data.message || "Login SSO gagal");
                    setType("error");
                    setOpen(true);
                    setLoading(false);
                    return;
                }

                // Simpan token custom ke localStorage (buat Unity)
                if (data.data && data.data.token) {
                    localStorage.setItem("accessToken", data.data.token);

                    // Inject session ke NextAuth via provider "sso" agar getServerSession & middleware jalan
                    await signIn("sso", {
                        token: data.data.token, // <- PENTING! KIRIM JWT custom ke NextAuth
                        email: data.data.email,
                        name: data.data.name,
                        nik: data.data.nik,
                        role: data.data.role || "user",
                        redirect: false, // manual redirect biar FE bisa kontrol
                    });

                    // Arahkan ke halaman
                    router.push(data.data.role === "admin" ? "/dashboard" : "/simulation");
                    return;
                } else {
                    setMessage("Login SSO sukses tapi tidak ada token.");
                    setType("error");
                    setOpen(true);
                }
            } catch (err) {
                setMessage("Gagal login SSO: " + err.message);
                setType("error");
                setOpen(true);
            } finally {
                setLoading(false);
            }
        }
    };

    return (
        <div className="flex min-h-screen w-full">
            <IntegrationNoticeDialog />
            <div className="relative w-full md:w-1/2 bg-white flex items-center justify-center px-6 overflow-hidden">
                <div className="absolute top-0 right-0 w-[900px] h-[900px] bg-no-repeat bg-contain bg-[url('/image/bg.png')] z-0 opacity-10" />
                <Snackbar open={open} autoHideDuration={4000} onClose={() => setOpen(false)} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
                    <Alert onClose={() => setOpen(false)} severity={type} sx={{ width: "100%" }}>
                        {message}
                    </Alert>
                </Snackbar>

                <form onSubmit={handleSubmit} className="relative z-10 w-full max-w-sm">
                    <div className="flex justify-center mb-6">
                        <Link href="/">
                            <Image src="/image/corpu.png" alt="Logo" width={300} height={100} />
                        </Link>
                    </div>

                    <h2 className="text-2xl font-semibold text-gray-800 text-center mb-2">Selamat Datang!</h2>
                    <p className="text-sm text-gray-500 text-center mb-6">Akses myCoon untuk meningkatkan skill consultative selling</p>

                    <div className="flex justify-center mb-6 space-x-4">
                        <button type="button" onClick={() => setMode("email")} className={`px-4 py-2 rounded ${mode === "email" ? "bg-red-600 text-white" : "bg-gray-200"}`}>Login Email</button>
                        <button type="button" onClick={() => setMode("sso")} className={`px-4 py-2 rounded ${mode === "sso" ? "bg-red-600 text-white" : "bg-gray-200"}`}>Login SSO</button>
                    </div>

                    {mode === "email" ? (
                        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required fullWidth margin="normal" placeholder="Masukkan email" />
                    ) : (
                        <TextField label="Email atau NIK" type="text" value={username} onChange={(e) => setUsername(e.target.value)} required fullWidth margin="normal" placeholder="Masukkan Email atau NIK" />
                    )}

                    <TextField label="Kata Sandi" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} required fullWidth margin="normal" placeholder="Kata Sandi" InputProps={{
                        endAdornment: (
                            <InputAdornment position="end">
                                <IconButton onClick={() => setShowPassword(!showPassword)} edge="end">
                                    {showPassword ? <VisibilityOff /> : <Visibility />}
                                </IconButton>
                            </InputAdornment>
                        ),
                    }} />

                    <div className="flex items-center justify-between text-sm mt-2 mb-6">
                        <label className="flex items-center space-x-2">
                            <input type="checkbox" className="form-checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
                            <span>Ingatkan Saya</span>
                        </label>
                        <Link href="https://mydigilearn.id/auth/forgot-password" target="_blank" className="text-red-600 hover:underline">Lupa Kata Sandi?</Link>
                    </div>

                    <button type="submit" disabled={loading} className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 transition duration-200 font-semibold">
                        {loading ? "Memproses..." : "Masuk"}
                    </button>

                    <p className="text-sm text-center text-gray-500 mt-6">Belum punya akun? <Link href="https://mydigilearn.id/auth/register" target="_blank" className="text-red-600 font-medium hover:underline">Buat Akun</Link></p>
                    <p className="text-xs text-center text-gray-400 mt-8">© 2025 smarteye.id x marshall. All Rights Reserved.</p>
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
