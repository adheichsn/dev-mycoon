"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";

export default function RegisterForm() {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState("");
    const [type, setType] = useState("success");
    const router = useRouter();

    const handleRegister = async (e) => {
        e.preventDefault();

        if (password.length < 8) {
            setType("error");
            setMessage("Password must be at least 8 characters long.");
            setOpen(true);
            return;
        }

        const res = await fetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password }),
        });

        const data = await res.json();

        if (res.ok) {
            setType("success");
            setMessage("Registration successful!");
            setOpen(true);
            setTimeout(() => {
                router.push("/pages/login");
            }, 2000);
        } else {
            setType("error");
            setMessage(data.message || "Registration failed.");
            setOpen(true);
        }
    };

    return (
        <div className="flex justify-center items-center h-screen bg-[#F2F2F2] relative">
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

            <form onSubmit={handleRegister} className="bg-white p-8 rounded-lg shadow-lg w-96 border-t-4 border-[#1E2956]">
                <Link href={"/pages/register"}>
                    <Image
                        src={"/image/corpu.png"}
                        alt="Telkom Indonesia"
                        width={220}
                        height={50}
                        className="mx-auto mb-6"
                    />
                </Link>
                <h2 className="text-xl font-bold text-center text-[#2599A6] mb-6">Create Your Account</h2>
                <div className="mb-4">
                    <input
                        type="text"
                        placeholder="Name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-[#2599A6]"
                    />
                </div>
                <div className="mb-4">
                    <input
                        type="email"
                        placeholder="Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-[#2599A6]"
                    />
                </div>
                <div className="mb-6">
                    <input
                        type="password"
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-[#2599A6]"
                    />
                </div>
                <button
                    type="submit"
                    className="w-full bg-[#2599A6] text-white py-2 rounded hover:bg-[#1E2956] transition duration-200 font-semibold"
                >
                    Register
                </button>
            </form>
        </div>
    );
}
