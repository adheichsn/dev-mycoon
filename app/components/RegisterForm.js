"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";

export default function RegisterForm() {
    const [formData, setFormData] = useState({
        name: "",
        email: "",
        password: "",
        confirmPassword: "",
    });
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [agree, setAgree] = useState(false);
    const [message, setMessage] = useState("");
    const [type, setType] = useState("success");
    const [open, setOpen] = useState(false);
    const router = useRouter();

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const showAlert = (msg, severity = "error") => {
        setMessage(msg);
        setType(severity);
        setOpen(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!agree) {
            showAlert("Silakan setujui Kebijakan Privasi & Ketentuan.");
            return;
        }

        if (formData.password.length < 8) {
            showAlert("Password minimal 8 karakter.");
            return;
        }

        if (formData.password !== formData.confirmPassword) {
            showAlert("Password dan konfirmasi tidak cocok.");
            return;
        }

        const res = await fetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(formData),
        });

        const data = await res.json();
        if (res.ok) {
            showAlert("Registrasi berhasil!", "success");
            setTimeout(() => router.push("/pages/login"), 2000);
        } else {
            showAlert(data.message || "Registrasi gagal.");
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
                className="bg-white px-8 py-10 rounded-lg shadow-md w-[460px] border border-gray-100"
            >
                <div className="flex justify-center mb-6">
                    <Image src="/image/corpu.png" alt="Telkom Indonesia" width={220} height={50} />
                </div>

                <h2 className="text-xl font-bold text-center text-gray-800 mb-1">Buat Akun</h2>
                <p className="text-sm text-center text-gray-500 mb-6">
                    Buat akun untuk mengakses konten menarik <br/>Simulation Based Learning
                </p>

                {/* Name */}
                <div className="mb-4">
                    <label className="text-sm font-medium text-gray-700 block mb-1">Name</label>
                    <input
                        type="text"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                </div>

                {/* Email */}
                <div className="mb-4">
                    <label className="text-sm font-medium text-gray-700 block mb-1">Email</label>
                    <input
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                </div>

                {/* Password */}
                <div className="mb-4 relative">
                    <label className="text-sm font-medium text-gray-700 block mb-1">Password</label>
                    <input
                        type={showPassword ? "text" : "password"}
                        name="password"
                        value={formData.password}
                        onChange={handleChange}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                    <span
                        className="absolute right-3 top-9 cursor-pointer text-gray-500"
                        onClick={() => setShowPassword((prev) => !prev)}
                    >
                        {showPassword ? <VisibilityOff /> : <Visibility />}
                    </span>
                </div>

                {/* Konfirmasi Password */}
                <div className="mb-4 relative">
                    <label className="text-sm font-medium text-gray-700 block mb-1">Konfirmasi Password</label>
                    <input
                        type={showConfirm ? "text" : "password"}
                        name="confirmPassword"
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                    <span
                        className="absolute right-3 top-9 cursor-pointer text-gray-500"
                        onClick={() => setShowConfirm((prev) => !prev)}
                    >
                        {showConfirm ? <VisibilityOff /> : <Visibility />}
                    </span>
                </div>

                {/* Checkbox */}
                <div className="flex items-start mb-6 text-sm text-gray-600">
                    <input
                        type="checkbox"
                        className="mt-1 mr-2"
                        checked={agree}
                        onChange={(e) => setAgree(e.target.checked)}
                    />
                    <span>
                        Saya telah membaca dan menyetujui{" "}
                        <Link href="/privacy" className="text-red-600 underline" target="_blank">
                            Kebijakan Privasi dan Ketentuan
                        </Link>
                    </span>
                </div>

                {/* Submit */}
                <button
                    type="submit"
                    className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 transition duration-200 font-semibold"
                >
                    Daftar
                </button>

                {/* Redirect login */}
                <p className="text-sm text-center text-gray-500 mt-4">
                    Sudah punya akun?{" "}
                    <Link href="/pages/login" className="text-red-600 font-medium hover:underline">
                        Masuk.
                    </Link>
                </p>
            </form>
        </div>
    );
}
