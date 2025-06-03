"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { signIn, getSession } from "next-auth/react";
import Link from "next/link";
import Image from "next/image";

import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import IconButton from "@mui/material/IconButton";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import Fade from "@mui/material/Fade";

import IntegrationNoticeDialog from "./ui/IntegrationNoticeDialog";

export default function LoginForm() {
    const [loginMethod, setLoginMethod] = useState("email");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [type, setType] = useState("error");
    const [open, setOpen] = useState(false);

    const router = useRouter();

    useEffect(() => {
        const savedEmail = localStorage.getItem("rememberedEmail");
        const remember = localStorage.getItem("rememberMe") === "true";
        if (remember && savedEmail) {
            setEmail(savedEmail);
            setRememberMe(true);
        }
    }, []);

    // Utility function to wait for session availability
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
        setMessage("");

        if (loginMethod === "email") {
            // Validasi email format
            const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
            if (!isValidEmail) {
                setMessage("Format email tidak valid.");
                setType("error");
                setOpen(true);
                setLoading(false);
                return;
            }
        }

        // Simpan email untuk fitur "remember me"
        if (rememberMe) {
            localStorage.setItem("rememberMe", "true");
            localStorage.setItem("rememberedEmail", email);
        } else {
            localStorage.removeItem("rememberMe");
            localStorage.removeItem("rememberedEmail");
        }

        if (loginMethod === "email") {
            // Login via email/password dengan NextAuth provider "credentials-email"
            const res = await signIn("credentials-email", {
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

            // Tunggu session ready
            const session = await waitUntilSessionExists();
            if (session?.user?.role) {
                router.push(session.user.role === "admin" ? "/dashboard" : "/simulation");
            } else {
                setMessage("Gagal mengambil sesi pengguna.");
                setType("error");
                setOpen(true);
            }
        } else {
            // Login via SSO dengan NextAuth provider "credentials-sso"
            const res = await signIn("credentials-sso", {
                redirect: false,
                username: email, // bisa email atau NIK
                password,
            });

            if (res?.error) {
                setMessage(res.error);
                setType("error");
                setOpen(true);
                setLoading(false);
                return;
            }

            // Langsung redirect setelah login SSO sukses
            router.push("/simulation");
        }

        setLoading(false);
    };

    return (
        <div className="flex min-h-screen w-full">
            {/* <IntegrationNoticeDialog /> */}

            {/* LEFT */}
            <div className="relative w-full md:w-1/2 bg-white flex items-center justify-center px-6 overflow-hidden">
                <div className="absolute top-0 right-0 w-[900px] h-[900px] bg-no-repeat bg-contain bg-[url('/image/bg.png')] z-0 opacity-10" />

                {/* Snackbar */}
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

                {/* Form */}
                <form onSubmit={handleSubmit} className="relative z-10 w-full max-w-sm">
                    <div className="flex justify-center mb-6">
                        <Link href="/">
                            <Image src="/image/corpu.png" alt="Logo" width={300} height={100} />
                        </Link>
                    </div>

                    <h2 className="text-2xl font-semibold text-gray-800 text-center mb-2">Selamat Datang!</h2>
                    <p className="text-sm text-gray-500 text-center mb-6">
                        Akses myCoon untuk meningkatkan skill consultative selling
                    </p>

                    {/* Toggle Login Method */}
                    <div className="flex justify-center mb-5">
                        <button
                            type="button"
                            onClick={() => setLoginMethod("sso")}
                            className={`w-1/2 py-2 text-sm border rounded-l-md font-medium transition-all duration-200 ${loginMethod === "sso"
                                    ? "bg-red-600 text-white border-red-600"
                                    : "bg-white text-gray-700 border-gray-300 hover:bg-gray-100"
                                }`}
                        >
                            Telkom SSO
                        </button>
                        <button
                            type="button"
                            onClick={() => setLoginMethod("email")}
                            className={`w-1/2 py-2 text-sm border rounded-r-md font-medium transition-all duration-200 ${loginMethod === "email"
                                    ? "bg-red-600 text-white border-red-600"
                                    : "bg-white text-gray-700 border-gray-300 hover:bg-gray-100"
                                }`}
                        >
                            Email
                        </button>
                    </div>

                    {/* Input Fields */}
                    <Fade in timeout={300}>
                        <div className="space-y-4">
                            <TextField
                                label={loginMethod === "email" ? "Email" : "Email atau NIK"}
                                type="text"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                fullWidth
                                margin="normal"
                                placeholder={loginMethod === "email" ? "Enter email" : "Enter email or NIK"}
                            />

                            <TextField
                                label="Password"
                                type={showPassword ? "text" : "password"}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                fullWidth
                                margin="normal"
                                placeholder="Enter password"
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
                        </div>
                    </Fade>

                    <div className="flex items-center justify-between text-sm mt-4 mb-6">
                        <label className="flex items-center space-x-2">
                            <input
                                type="checkbox"
                                className="form-checkbox"
                                checked={rememberMe}
                                onChange={(e) => setRememberMe(e.target.checked)}
                            />
                            <span>Ingatkan Saya</span>
                        </label>
                        <Link href="/forgot-password" className="text-red-600 hover:underline">
                            Lupa Kata Sandi?
                        </Link>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full h-12 bg-red-600 text-white text-sm rounded font-semibold hover:bg-red-700 transition-all duration-200"
                    >
                        {loading ? "Memproses..." : "Masuk"}
                    </button>

                    <p className="text-sm text-center text-gray-500 mt-6">
                        Belum punya akun?{" "}
                        <Link href="/pages/register" className="text-red-600 font-medium hover:underline">
                            Buat Akun
                        </Link>
                    </p>

                    <p className="text-xs text-center text-gray-400 mt-8">© 2025 smarteye.id x marshall. All Rights Reserved.</p>
                </form>
            </div>

            {/* RIGHT */}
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
