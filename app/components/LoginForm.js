"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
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
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState("");
    const [type, setType] = useState("error");
    const router = useRouter();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        const res = await signIn("credentials", {
            redirect: false,
            email,
            password,
        });

        setLoading(false);

        if (res?.error) {
            setMessage(res.error);
            setType("error");
            setOpen(true);
        } else {
            const sessionRes = await fetch("/api/auth/session");
            const session = await sessionRes.json();
            const role = session?.user?.role;

            if (role === "admin") {
                router.push("/dashboard");
            } else {
                router.push("/simulation");
            }
        }
    };

    return (
        <div className="flex justify-center items-center h-screen bg-[#F2F2F2] px-4">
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

            <form
                onSubmit={handleSubmit}
                className="bg-white px-8 py-10 rounded-lg shadow-md w-[430px] border border-gray-100"
            >
                <div className="flex justify-center mb-6">
                    <Image src="/image/corpu.png" alt="Telkom Indonesia" width={200} height={50} />
                </div>

                <div className="bg-blue-50 text-sm text-gray-700 p-4 rounded mb-6">
                    <strong>Halo, selamat datang kembali</strong><br />
                    Masukkan Email dan password untuk mengakses akun anda
                </div>

                <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                    <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                </div>

                <div className="mb-6 relative">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                    <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                    <span
                        className="absolute right-3 top-[38px] cursor-pointer text-gray-500"
                        onClick={() => setShowPassword((prev) => !prev)}
                    >
                        {showPassword ? <VisibilityOff /> : <Visibility />}
                    </span>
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
                    <Link href="/pages/register" className="text-red-600 font-medium hover:underline hover:text-red-700">
                        Buat akun disini.
                    </Link>
                </p>
            </form>
        </div>
    );
}
