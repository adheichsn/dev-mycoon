"use client";

import { useState, useEffect } from "react";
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
        division_id: "",
        witel_id: "",
    });

    const [divisions, setDivisions] = useState([]);
    const [witels, setWitels] = useState([]);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [agree, setAgree] = useState(false);
    const [message, setMessage] = useState("");
    const [type, setType] = useState("success");
    const [open, setOpen] = useState(false);
    const router = useRouter();

    useEffect(() => {
        const fetchDivisions = async () => {
            try {
                const res = await fetch("/api/users/divisions");
                const data = await res.json();
                setDivisions(Array.isArray(data) ? data : []);
            } catch {
                setDivisions([]);
            }
        };
        fetchDivisions();
    }, []);

    const handleDivisionChange = async (e) => {
        const division_id = e.target.value;
        setFormData((prev) => ({ ...prev, division_id, witel_id: "" }));

        try {
            const res = await fetch(`/api/users/witels?division_id=${division_id}`);
            const data = await res.json();
            setWitels(Array.isArray(data) ? data : []);
        } catch {
            setWitels([]);
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const showAlert = (msg, severity = "error") => {
        setMessage(msg);
        setType(severity);
        setOpen(true);
    };

    const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.division_id) return showAlert("Pilih Divisi terlebih dahulu.");
        if (!formData.witel_id) return showAlert("Pilih Wilayah terlebih dahulu.");
        if (!agree) return showAlert("Setujui kebijakan privasi & syarat.");
        if (!validateEmail(formData.email)) return showAlert("Format email tidak valid.");
        if (formData.password.length < 8) return showAlert("Password minimal 8 karakter.");
        if (formData.password !== formData.confirmPassword) return showAlert("Konfirmasi password tidak cocok.");

        try {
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
        } catch {
            showAlert("Terjadi kesalahan saat registrasi.");
        }
    };

    return (
        <div className="flex min-h-screen w-full bg-gray-100">
            {/* LEFT */}
            <div className="relative w-full md:w-1/2 bg-white flex items-center justify-center px-6 overflow-hidden">
                {/* Backgrounds */}
                <div className="absolute top-0 right-0 w-[900px] h-[900px] bg-no-repeat bg-contain bg-[url('/image/bg.png')] z-0 opacity-20" />
                <div className="absolute bottom-0 left-0 w-[900px] h-[900px] bg-no-repeat bg-contain bg-[url('/image/bg-1.png')] z-0 opacity-20" />

                {/* Form */}
                <form onSubmit={handleSubmit} className="relative z-10 w-full max-w-sm md:max-w-md">
                    <div className="flex justify-center mb-6">
                        <Link href="/">
                            <Image src="/image/corpu.png" alt="Logo" width={200} height={100} priority />
                        </Link>
                    </div>

                    <h2 className="text-2xl font-semibold text-gray-800 text-center mb-2">Buat akun MyCoon</h2>
                    <p className="text-sm text-gray-500 text-center mb-6">Mulai perjalananmu dalam consultative selling!</p>

                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700">Nama Lengkap</label>
                        <input
                            type="text"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-red-600"
                        />
                    </div>

                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700">Email</label>
                        <input
                            type="email"
                            name="email"
                            value={formData.email}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-red-600"
                        />
                    </div>

                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700">Divisi Regional</label>
                        <select
                            name="division_id"
                            value={formData.division_id}
                            onChange={handleDivisionChange}
                            required
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-red-600"
                        >
                            <option value="">Pilih Divisi</option>
                            {divisions.map((d) => (
                                <option key={d.id} value={d.id}>{d.name}</option>
                            ))}
                        </select>
                    </div>

                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700">Wilayah (Witel)</label>
                        <select
                            name="witel_id"
                            value={formData.witel_id}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-red-600"
                        >
                            <option value="">Pilih Wilayah</option>
                            {witels.length > 0 ? (
                                witels.map((w) => (
                                    <option key={w.id} value={w.id}>{w.name}</option>
                                ))
                            ) : (
                                <option value="" disabled>Tidak ada wilayah</option>
                            )}
                        </select>
                    </div>

                    <div className="mb-4 relative">
                        <label className="block text-sm font-medium text-gray-700">Kata Sandi</label>
                        <input
                            type={showPassword ? "text" : "password"}
                            name="password"
                            value={formData.password}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-red-600"
                        />
                        <span className="absolute right-3 top-9 text-gray-500 cursor-pointer" onClick={() => setShowPassword(!showPassword)}>
                            {showPassword ? <VisibilityOff /> : <Visibility />}
                        </span>
                    </div>

                    <div className="mb-4 relative">
                        <label className="block text-sm font-medium text-gray-700">Konfirmasi Kata Sandi</label>
                        <input
                            type={showConfirm ? "text" : "password"}
                            name="confirmPassword"
                            value={formData.confirmPassword}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-red-600"
                        />
                        <span className="absolute right-3 top-9 text-gray-500 cursor-pointer" onClick={() => setShowConfirm(!showConfirm)}>
                            {showConfirm ? <VisibilityOff /> : <Visibility />}
                        </span>
                    </div>

                    <div className="flex items-start mb-4 text-sm text-gray-600">
                        <input
                            type="checkbox"
                            className="mt-1 mr-2"
                            checked={agree}
                            onChange={(e) => setAgree(e.target.checked)}
                        />
                        <span>
                            Saya menyetujui{" "}
                            <Link href="/privacy" className="text-red-600 underline" target="_blank">
                                Kebijakan Privasi & Syarat
                            </Link>
                        </span>
                    </div>

                    <button type="submit" className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 font-semibold">
                        Daftar
                    </button>

                    <p className="text-sm text-center mt-4 text-gray-500">
                        Sudah punya akun?{" "}
                        <Link href="/pages/login" className="text-red-600 font-medium hover:underline">
                            Masuk
                        </Link>
                    </p>

                    <p className="text-xs text-center text-gray-400 mt-8">
                        © 2025 smarteye.id x marshall. All Rights Reserved.
                    </p>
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
        </div>
    );
}
