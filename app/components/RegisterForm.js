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
    const [witels, setWitels] = useState([]); // Ensure this is initialized as an empty array
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [agree, setAgree] = useState(false);
    const [message, setMessage] = useState("");
    const [type, setType] = useState("success");
    const [open, setOpen] = useState(false);
    const router = useRouter();

    // Fetch Divisions
    useEffect(() => {
        const fetchDivisions = async () => {
            const res = await fetch("/api/users/divisions");
            const data = await res.json();
            setDivisions(data);
        };
        fetchDivisions();
    }, []);

    // Fetch Witels for selected division
    const handleDivisionChange = async (e) => {
        const division_id = e.target.value;
        setFormData((prev) => ({ ...prev, division_id }));

        // Fetch witels based on selected division
        const res = await fetch(`/api/users/witels?division_id=${division_id}`);
        const data = await res.json();

        // Make sure we always set witels as an array, even if no data is returned
        setWitels(Array.isArray(data) ? data : []);
        setFormData((prev) => ({ ...prev, witel_id: "" }));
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

    const validateEmail = (email) => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Check if Divisi and Witel are selected
        if (!formData.division_id) {
            showAlert("Please select a Division.");
            return;
        }

        if (!formData.witel_id) {
            showAlert("Please select a Witel.");
            return;
        }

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
        <div className="flex min-h-screen bg-gray-100">
            {/* Left side - Form */}
            <div className="w-full md:w-1/2 flex items-center justify-center bg-white px-6 py-8">
                <form onSubmit={handleSubmit} className="w-full max-w-sm md:max-w-md">
                    <div className="flex justify-center mb-6">
                        <Link href="/">
                            <Image src="/image/mdl.png" alt="Logo" width={300} height={100} />
                        </Link>
                    </div>

                    <h2 className="text-2xl font-semibold text-gray-800 text-center mb-2">Ready to learn something new?</h2>
                    <p className="text-sm text-gray-500 text-center mb-6">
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
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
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
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                    </div>

                    {/* Division Dropdown */}
                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700">Select Division</label>
                        <select
                            name="division_id"
                            value={formData.division_id}
                            onChange={handleDivisionChange}
                            required
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
                        >
                            <option value="">Select Division</option>
                            {divisions.map((division) => (
                                <option key={division.id} value={division.id}>
                                    {division.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Witel Dropdown */}
                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700">Select Witel</label>
                        <select
                            name="witel_id"
                            value={formData.witel_id}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
                        >
                            <option value="">Select Witel</option>
                            {witels && witels.length > 0 ? (
                                witels.map((witel) => (
                                    <option key={witel.id} value={witel.id}>
                                        {witel.name}
                                    </option>
                                ))
                            ) : (
                                <option value="" disabled>No witels available</option>
                            )}
                        </select>
                    </div>

                    <div className="mb-4 relative">
                        <label className="block text-sm font-medium text-gray-700">Password</label>
                        <input
                            type={showPassword ? "text" : "password"}
                            name="password"
                            value={formData.password}
                            onChange={handleChange}
                            required
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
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
                            className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-red-600"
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

            {/* Right */}
            <div className="hidden md:flex w-1/2 bg-red-600 text-white relative">
                <div className="flex flex-col items-center justify-center text-center px-8 w-full">
                    <h2 className="text-2xl font-semibold mb-6">
                        Ging gang, gooli, gooli, gooli, gooli, Ging gang goo, Ging gang goo
                    </h2>
                    {/* <video
                        src="/video/furina.mp4"
                        autoPlay
                        loop
                        muted
                        playsInline
                        controls
                        width="400"
                        height="300"
                        className="rounded-md"
                    /> */}
                    <Image 
                        src="/image/jujutsulogo.png"
                        width={600}
                        height={600}
                        alt="logo"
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
