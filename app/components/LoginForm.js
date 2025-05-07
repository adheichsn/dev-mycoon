"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { signIn, getSession } from "next-auth/react";
import Link from "next/link";
import Image from "next/image";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";

export default function LoginForm() {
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

            setTimeout(() => {
                const passwordInput = document.getElementById("password");
                if (passwordInput) passwordInput.focus();
            }, 100);
        }
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        // Simpan data Remember Me di localStorage
        if (rememberMe) {
            localStorage.setItem("rememberMe", "true");
            localStorage.setItem("rememberedEmail", email);
        } else {
            localStorage.removeItem("rememberMe");
            localStorage.removeItem("rememberedEmail");
        }

        const res = await signIn("credentials", {
            redirect: true,  // Jangan redirect otomatis, tangani secara manual
            email,
            password,
            callbackUrl: "/simulation",  // URL yang akan dikunjungi setelah login berhasil
        });

        if (res?.error) {
            setMessage(res.error);  // Tampilkan error jika login gagal
            setType("error");
            setOpen(true);
            setLoading(false);
            return;
        }

        // Tunggu hingga session tersedia
        const checkSession = async (tries = 5) => {
            const session = await getSession();
            console.log('Session:', session); // Log session untuk memastikan session sudah benar

            const role = session?.user?.role;
            console.log('Role:', role); // Log role untuk memastikan nilai yang diterima

            if (role) {
                router.push(role === "admin" ? "/dashboard" : "/simulation");
            } else if (tries > 0) {
                setTimeout(() => checkSession(tries - 1), 500);
            } else {
                setMessage("Gagal mengambil sesi. Silakan coba lagi.");
                setType("error");
                setOpen(true);
            }

            setLoading(false);
        };

        checkSession();
    };

    return (
        <div className="flex min-h-screen">
            {/* Left: Login Section */}
            <div className="w-full md:w-1/2 flex items-center justify-center bg-white px-6">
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

                <form onSubmit={handleSubmit} className="w-full max-w-sm">
                    <div className="flex justify-center mb-6">
                        <Link href="/">
                            <Image src="/image/mdl.png" alt="Logo" width={300} height={100} />
                        </Link>
                    </div>

                    <h2 className="text-2xl font-semibold text-gray-800 text-center mb-2">Welcome Back!</h2>
                    <p className="text-sm text-gray-500 text-center mb-6">
                        Access your learning journey and unlock new opportunities.
                    </p>

                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            placeholder="Enter email"
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                    </div>

                    <div className="mb-4 relative">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                        <input
                            id="password"
                            type={showPassword ? "text" : "password"}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            placeholder="Enter password"
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                        <span
                            className="absolute right-3 top-9 cursor-pointer text-gray-500"
                            onClick={() => setShowPassword((prev) => !prev)}
                        >
                            {showPassword ? <VisibilityOff /> : <Visibility />}
                        </span>
                    </div>

                    <div className="flex items-center justify-between text-sm mb-6">
                        <label className="flex items-center space-x-2">
                            <input
                                type="checkbox"
                                className="form-checkbox"
                                checked={rememberMe}
                                onChange={(e) => setRememberMe(e.target.checked)}
                            />
                            <span>Remember Me</span>
                        </label>
                        <Link href="/forgot-password" className="text-red-600 hover:underline">Forgot password?</Link>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 transition duration-200 font-semibold"
                    >
                        {loading ? "Processing..." : "Sign In"}
                    </button>

                    <p className="text-sm text-center text-gray-500 mt-6">
                        Don’t have an account?{" "}
                        <Link href="/pages/register" className="text-red-600 font-medium hover:underline">
                            Create Account
                        </Link>
                    </p>

                    <p className="text-xs text-center text-gray-400 mt-8">
                        © 2025 smarteye.id x marshall, All Rights Reserved
                    </p>
                </form>
            </div>

            {/* Right: Illustration Section */}
            <div className="hidden md:flex w-1/2 bg-red-500 text-white relative">
                <div className="flex flex-col items-center justify-center text-center px-8 w-full">
                    <h2 className="text-2xl font-semibold mb-6">
                        Ging gang, gooli, gooli, gooli, gooli, Ging gang goo, Ging gang goo
                    </h2>
                    <video
                        src="/video/furina.mp4"
                        autoPlay
                        loop
                        muted
                        playsInline
                        controls
                        width="400"
                        height="300"
                        className="rounded-md"
                    />
                </div>
            </div>
        </div>
    );
}
