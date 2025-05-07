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

    const validateEmail = (email) => {
        // Validasi format email menggunakan regex
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!agree) {
            showAlert("Please agree to the Privacy Policy & Terms.");
            return;
        }

        if (!validateEmail(formData.email)) {
            showAlert("Invalid email format. Please use a valid email address.");
            return;
        }

        if (formData.password.length < 8) {
            showAlert("Password must be at least 8 characters.");
            return;
        }

        if (formData.password !== formData.confirmPassword) {
            showAlert("Password and confirmation do not match.");
            return;
        }

        try {
            const res = await fetch("/api/auth/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData),
            });

            const data = await res.json();
            if (res.ok) {
                showAlert("Registration successful!", "success");
                setTimeout(() => router.push("/pages/login"), 2000);
            } else {
                showAlert(data.message || "Registration failed.");
            }
        } catch (error) {
            showAlert("An error occurred during registration.");
        }
    };

    return (
        <div className="flex h-screen">
            {/* Left side - Form */}
            <div className="w-1/2 bg-white flex items-center justify-center">
                <form onSubmit={handleSubmit} className="w-full max-w-md p-8">
                    <div className="flex justify-center mb-6">
                        <Link href="/">
                            <Image src="/image/mdl.png" alt="Logo" width={300} height={100} />
                        </Link>
                    </div>

                    <h2 className="text-xl font-bold text-center mb-2">Ready to learn something new?</h2>
                    <p className="text-center text-sm text-gray-500 mb-6">
                        Create your account and begin your personal growth journey.
                    </p>

                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700">Name</label>
                        <input
                            type="text"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border rounded border-gray-300 focus:outline-none focus:ring-2 focus:ring-red-600"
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
                            className="w-full px-4 py-2 border rounded border-gray-300 focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                    </div>

                    <div className="mb-4 relative">
                        <label className="block text-sm font-medium text-gray-700">Password</label>
                        <input
                            type={showPassword ? "text" : "password"}
                            name="password"
                            value={formData.password}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border rounded border-gray-300 focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                        <span
                            className="absolute right-3 top-9 text-gray-500 cursor-pointer"
                            onClick={() => setShowPassword(!showPassword)}
                        >
                            {showPassword ? <VisibilityOff /> : <Visibility />}
                        </span>
                    </div>

                    <div className="mb-4 relative">
                        <label className="block text-sm font-medium text-gray-700">Confirm your Password</label>
                        <input
                            type={showConfirm ? "text" : "password"}
                            name="confirmPassword"
                            value={formData.confirmPassword}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border rounded border-gray-300 focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                        <span
                            className="absolute right-3 top-9 text-gray-500 cursor-pointer"
                            onClick={() => setShowConfirm(!showConfirm)}
                        >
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
                            I agree to the{" "}
                            <Link href="/privacy" className="text-red-600 underline" target="_blank">
                                Privacy Policy & Terms
                            </Link>
                        </span>
                    </div>

                    <button
                        type="submit"
                        className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 font-semibold"
                    >
                        Register
                    </button>

                    <p className="text-sm text-center mt-4 text-gray-500">
                        Already have an account?{" "}
                        <Link href="/pages/login" className="text-red-600 font-medium hover:underline">
                            Sign In
                        </Link>
                    </p>

                    <p className="text-xs text-center text-gray-400 mt-8">
                        © 2025 smarteye.id x marshall, All Right Reserved
                    </p>
                </form>
            </div>

            {/* Right side - Illustration */}
            <div className="hidden md:flex w-1/2 bg-red-700 text-white relative">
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

            {/* Snackbar Alert */}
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
