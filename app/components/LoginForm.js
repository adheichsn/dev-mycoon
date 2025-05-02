"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

export default function LoginForm() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const router = useRouter();

    const handleSubmit = async (e) => {
        e.preventDefault();
        const result = await signIn("credentials", {
            email,
            password,
            redirect: false,
        });

        if (result.error) {
            alert("Login failed: " + result.error);
        } else {
            router.push("/dashboard");
        }
    };

    return (
        <div className="flex justify-center items-center h-screen bg-[#F2F2F2]">
            <form onSubmit={handleSubmit} className="bg-white p-8 rounded-lg shadow-lg w-96 border-t-4 border-[##1F2754]">
                <Link href={"/pages/login"}>
                    <Image
                        src={"/image/corpu.png"}
                        alt="Telkom Indonesia"
                        width={220}
                        height={50}
                        className="mx-auto mb-6"
                    />
                </Link>
                <h2 className="text-xl font-bold text-center text-[#2996A3] mb-6">Sign in Your Account</h2>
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
                    className="w-full bg-[#2996A3] text-white py-2 rounded hover:bg-[#1F2754] transition duration-200 font-semibold"
                >
                    Sign In
                </button>
            </form>
        </div>
    );
}
