"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
    Snackbar,
    Alert,
    InputAdornment,
    IconButton,
    TextField,
    MenuItem,
} from "@mui/material";
import { Visibility, VisibilityOff } from "@mui/icons-material";

export default function RegisterForm() {
    const [formData, setFormData] = useState({
        name: "",
        email: "",
        password: "",
        confirmPassword: "",
        division_id: "",
        witel_id: "",
        gender: "none",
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
        fetch("/api/users/divisions")
            .then((res) => res.json())
            .then((data) => setDivisions(data || []));
    }, []);

    const handleDivisionChange = async (e) => {
        const division_id = e.target.value;
        setFormData((prev) => ({ ...prev, division_id, witel_id: "" }));
        try {
            const res = await fetch(`/api/users/witels?division_id=${division_id}`);
            const data = await res.json();
            setWitels(data || []);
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

    const validateEmail = (email) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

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
                setTimeout(() => router.push("/pages/login-email"), 2000);
            } else {
                showAlert(data.message || "Registrasi gagal.");
            }
        } catch {
            showAlert("Terjadi kesalahan saat registrasi.");
        }
    };

    return (
        <div className="flex min-h-screen w-full bg-gray-100">
            <div className="relative w-full md:w-1/2 bg-white flex items-center justify-center px-6">
                <form onSubmit={handleSubmit} className="w-full max-w-sm md:max-w-md">
                    <div className="mb-6 flex justify-center">
                        <Link href="/">
                            <Image src="/logo/Mycoon.png" alt="Logo" width={200} height={100} priority />
                        </Link>
                    </div>

                    <h2 className="text-2xl font-semibold text-gray-800 text-center mb-2">Buat akun MyCoon</h2>
                    <p className="text-sm text-gray-500 text-center mb-6">Mulai perjalananmu dalam consultative selling!</p>

                    <TextField
                        label="Nama Lengkap"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        fullWidth
                        required
                        margin="normal"
                    />

                    <TextField
                        label="Email"
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        fullWidth
                        required
                        margin="normal"
                    />

                    <TextField
                        select
                        label="Jenis Kelamin"
                        name="gender"
                        value={formData.gender}
                        onChange={handleChange}
                        fullWidth
                        required
                        margin="normal"
                    >
                        <MenuItem value="PRIA">Pria</MenuItem>
                        <MenuItem value="WANITA">Wanita</MenuItem>
                        <MenuItem value="none">Non-Binary</MenuItem>
                    </TextField>

                    <TextField
                        select
                        label="Divisi Regional"
                        name="division_id"
                        value={formData.division_id}
                        onChange={handleDivisionChange}
                        fullWidth
                        required
                        margin="normal"
                    >
                        <MenuItem value="">Pilih Divisi</MenuItem>
                        {divisions.map((d) => (
                            <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
                        ))}
                    </TextField>

                    <TextField
                        select
                        label="Wilayah (Witel)"
                        name="witel_id"
                        value={formData.witel_id}
                        onChange={handleChange}
                        fullWidth
                        required
                        margin="normal"
                    >
                        <MenuItem value="">Pilih Wilayah</MenuItem>
                        {witels.map((w) => (
                            <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>
                        ))}
                    </TextField>

                    <TextField
                        label="Kata Sandi"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        value={formData.password}
                        onChange={handleChange}
                        fullWidth
                        required
                        margin="normal"
                        InputProps={{
                            endAdornment: (
                                <InputAdornment position="end">
                                    <IconButton onClick={() => setShowPassword((prev) => !prev)} edge="end">
                                        {showPassword ? <VisibilityOff /> : <Visibility />}
                                    </IconButton>
                                </InputAdornment>
                            )
                        }}
                    />

                    <TextField
                        label="Konfirmasi Kata Sandi"
                        name="confirmPassword"
                        type={showConfirm ? "text" : "password"}
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        fullWidth
                        required
                        margin="normal"
                        InputProps={{
                            endAdornment: (
                                <InputAdornment position="end">
                                    <IconButton onClick={() => setShowConfirm((prev) => !prev)} edge="end">
                                        {showConfirm ? <VisibilityOff /> : <Visibility />}
                                    </IconButton>
                                </InputAdornment>
                            )
                        }}
                    />

                    <div className="flex items-start mb-4 text-sm text-gray-600">
                        <input type="checkbox" className="mt-1 mr-2" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                        <span>Saya menyetujui <Link href="/privacy" className="text-red-600 underline" target="_blank">Kebijakan Privasi & Syarat</Link></span>
                    </div>

                    <button type="submit" className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 font-semibold">
                        Daftar
                    </button>

                    <p className="text-sm text-center mt-4 text-gray-500">
                        Sudah punya akun? <Link href="/pages/login-email" className="text-red-600 font-medium hover:underline">Masuk</Link>
                    </p>

                    <p className="text-xs text-center text-gray-400 mt-8">
                        © 2025 smarteye.id x marshall. All Rights Reserved.
                    </p>
                </form>
            </div>

            <div className="hidden md:flex w-1/2 bg-cover bg-center bg-[url('/image/bg-merah.png')] text-white items-center justify-center">
                <div className="flex flex-col items-center text-center px-8">
                    <h2 className="text-2xl font-semibold mb-6">Game On - Skill Up</h2>
                    <Image src="/image/mycoon-laptop.png" alt="Raccoon Mascot" width={500} height={500} />
                </div>
            </div>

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
