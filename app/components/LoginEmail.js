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

export default function LoginEmailForm() {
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
            setMessage("Login berhasil. Mengarahkan...");
            setType("success");
            setOpen(true);
            setTimeout(() => {
                router.push(role === "admin" ? "/dashboard" : "/simulation");
            }, 1000);
        } else {
            setMessage("Login berhasil tapi role tidak ditemukan.");
            setType("error");
            setOpen(true);
        }

        if (rememberMe) {
            localStorage.setItem("rememberedEmail", email);
            localStorage.setItem("rememberMe", "true");
        } else {
            localStorage.removeItem("rememberedEmail");
            localStorage.removeItem("rememberMe");
        }
        setLoading(false);
    };

    return (
        <div className="flex flex-col items-center justify-center h-screen bg-gray-100 text-center">
            <h1 className="text-6xl font-bold text-red-600">404</h1>
            <h2 className="text-2xl font-semibold mt-4 text-gray-800">Oops! Halaman tidak ditemukan.</h2>
            <p className="text-gray-600 mt-2">Sepertinya halaman yang Anda cari tidak tersedia.</p>
            <Link href="/pages/login" className="mt-6 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">Kembali ke Beranda</Link>
        </div>
    );
}
