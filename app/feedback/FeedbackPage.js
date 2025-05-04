"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSession } from "next-auth/react";
import Image from "next/image";

const feedbackData = [
    { value: 1, iconOn: "/feedback/on-poor.svg", iconOff: "/feedback/off-poor.svg" },
    { value: 2, iconOn: "/feedback/on-fair.svg", iconOff: "/feedback/off-fair.svg" },
    { value: 3, iconOn: "/feedback/on-average.svg", iconOff: "/feedback/off-average.svg" },
    { value: 4, iconOn: "/feedback/on-good.svg", iconOff: "/feedback/off-good.svg" },
    { value: 5, iconOn: "/feedback/on-excellent.svg", iconOff: "/feedback/off-excellent.svg" },
];

export default function FeedbackPage() {
    const { data: session, status } = useSession();
    const router = useRouter();

    const [feedbackRating, setFeedbackRating] = useState(null);
    const [hovered, setHovered] = useState(10);
    const [description, setDescription] = useState("");
    const [greeting, setGreeting] = useState(false);

    useEffect(() => {
        if (status === "unauthenticated") {
            router.push("/pages/login?popup=true");
        }
    }, [status, router]);

    const handlePost = async (e) => {
        e.preventDefault();

        const session = await getSession();
        const token = session?.token;

        const res = await fetch("/api/feedback", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                message: description,
                rating: feedbackRating,
            }),
        });

        if (res.ok) {
            setGreeting(true);
        } else {
            const error = await res.json();
            console.error("Feedback gagal:", error);
        }
    };


    if (status === "loading") return <p className="text-center text-white">Loading...</p>;

    return (
        <main className="flex justify-center mt-20 bg-white">
            <div className="max-w-[450px] md:shadow-[0px_4px_8px_0px_#00000015] rounded-lg px-4 md:px-6 py-6 md:py-8 h-max bg-white">
                {greeting ? (
                    <div className="w-max mx-auto mt-4 lg:mt-8">
                        <div className="w-max mx-auto border rounded-md text-sm lg:text-base p-8 text-center">
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                height="24"
                                viewBox="0 -960 960 960"
                                width="24"
                                className="mx-auto mb-2"
                            >
                                <path d="m344-60-76-128-144-32 14-148-98-112 98-112-14-148 144-32 76-128 136 58 136-58 76 128 144 32-14 148 98 112-98 112 14 148-144 32-76 128-136-58-136 58Zm34-102 102-44 104 44 56-96 110-26-10-112 74-84-74-86 10-112-110-24-58-96-102 44-104-44-56 96-110 24 10 112-74 86 74 84-10 114 110 24 58 96Zm102-318Zm-42 142 226-226-56-58-170 170-86-84-56 56 142 142Z" />
                            </svg>
                            <p>Masukan Anda telah diterima,</p>
                            <p>Terima kasih telah membagikan Feedback Anda!</p>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Headline */}
                        <div className="text-neutral01 mb-4 lg:mb-6 text-center">
                            <strong className="text-lg lg:text-xl">Berikan Feedback</strong>
                            <p className="text-sm lg:text-base text-gray-600">
                                Berikan nilai pada pengalaman penggunaan Anda
                            </p>
                        </div>

                        {/* Form */}
                        <form onSubmit={handlePost} className="flex flex-col gap-4 items-end">
                            {/* Emoji rating */}
                            <div className="mx-auto flex items-center gap-1 min-h-14">
                                {feedbackData.map((fd) => (
                                    <label
                                        key={fd.value}
                                        className="relative cursor-pointer transition duration-500 ease-in-out transform hover:scale-110"
                                    >
                                        <input
                                            type="radio"
                                            value={fd.value}
                                            checked={fd.value === feedbackRating}
                                            onChange={(e) => setFeedbackRating(Number(e.target.value))}
                                            onMouseEnter={() => setHovered(fd.value)}
                                            onMouseLeave={() => setHovered(10)}
                                            className="opacity-0 absolute inset-0 w-full h-full z-10 cursor-pointer"
                                            required
                                        />
                                        <Image
                                            src={
                                                hovered === fd.value || fd.value === feedbackRating
                                                    ? fd.iconOn
                                                    : fd.iconOff
                                            }
                                            alt={`Rating ${fd.value}`}
                                            width={50}
                                            height={50}
                                        />
                                    </label>
                                ))}
                            </div>

                            {/* Textarea feedback */}
                            <div className="w-full flex flex-col gap-1 text-neutral-700">
                                <label htmlFor="commentField" className="text-center">
                                    Jelaskan alasan dari nilai yang Anda berikan
                                </label>
                                <textarea
                                    id="commentField"
                                    className="p-3 border border-gray-300 rounded-md"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    required
                                />
                            </div>

                            {/* Submit button */}
                            <button
                                type="submit"
                                className="mt-2 bg-red-600 text-white px-6 py-2 rounded-md font-semibold hover:bg-red-700 transition-all"
                            >
                                Kirim
                            </button>
                        </form>
                    </>
                )}
            </div>
        </main>
    );
}
