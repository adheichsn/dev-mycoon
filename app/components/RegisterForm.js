"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";

export default function RegisterForm() {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const handleRegister = async (e) => {
        e.preventDefault();

        const res = await fetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password }),
        });

        if (res.ok) {
            alert("Registration successful. You can now login.");
        } else {
            const data = await res.json();
            alert(data.message);
        }
    };

    return (
        <div className="flex justify-center items-center h-screen bg-[#F2F2F2]">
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
