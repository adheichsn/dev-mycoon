"use client";

import { useSession, getSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Image from "next/image";

const feedbackData = [
    { value: 1, iconOn: "/feedback/star-on.png", iconOff: "/feedback/star-off.svg" },
    { value: 2, iconOn: "/feedback/star-on.png", iconOff: "/feedback/star-off.svg" },
    { value: 3, iconOn: "/feedback/star-on.png", iconOff: "/feedback/star-off.svg" },
    { value: 4, iconOn: "/feedback/star-on.png", iconOff: "/feedback/star-off.svg" },
    { value: 5, iconOn: "/feedback/star-on.png", iconOff: "/feedback/star-off.svg" },
];

export default function FeedbackPage() {
    const { data: session, status } = useSession();
    const router = useRouter();

    const [feedbackRating, setFeedbackRating] = useState(null);
    const [hovered, setHovered] = useState(null);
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
        const token = session?.user?.token;

        try {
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
                let errorData = {};
                try {
                    errorData = await res.json();
                } catch (err) {
                    errorData = { message: "Failed to parse error response", raw: await res.text() };
                }
                console.error("Feedback gagal:", errorData);
            }
        } catch (err) {
            console.error("Terjadi kesalahan saat kirim feedback:", err);
        }
    };

    if (status === "loading") {
        return <p className="text-center text-gray-500">Loading...</p>;
    }

    return (
        <main className="flex justify-center mt-20 bg-white px-4">
            <div className="max-w-[450px] w-full md:shadow-[0px_4px_8px_0px_#00000015] rounded-lg px-4 md:px-6 py-6 md:py-8 bg-white">
                {greeting ? (
                    <div className="w-max mx-auto mt-4 lg:mt-8">
                        <div className="w-max mx-auto border rounded-md text-sm lg:text-base p-8 text-center">
                            <svg xmlns="http://www.w3.org/2000/svg" height="24" width="24" className="mx-auto mb-2 text-green-600" fill="currentColor">
                                <path d="M12 2a10 10 0 1 0 0.001 20.001A10 10 0 0 0 12 2Zm4.7 7.3-5.1 5.1-2.6-2.6-1.4 1.4 4 4 6.5-6.5-1.4-1.4Z" />
                            </svg>
                            <p>Masukan Anda telah diterima,</p>
                            <p>Terima kasih telah membagikan Feedback Anda!</p>
                            <button
                                className="mt-6 bg-gray-200 hover:bg-gray-300 text-gray-700 px-6 py-2 rounded-md font-semibold transition-all"
                                onClick={() => router.push("/")}
                            >
                                Kembali ke Home
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="text-center mb-4 lg:mb-6">
                            <strong className="text-lg lg:text-xl">Berikan Feedback</strong>
                            <p className="text-sm lg:text-base text-gray-600">Nilai pengalaman belajar consultative selling melalui myCoon</p>
                        </div>

                        <form onSubmit={handlePost} className="flex flex-col gap-4 items-end">
                            {/* Star Rating */}
                            <div className="mx-auto flex items-center gap-1 min-h-14">
                                {feedbackData.map((fd) => (
                                    <label
                                        key={fd.value}
                                        className="relative cursor-pointer transition duration-300 ease-in-out transform hover:scale-110"
                                    >
                                        <input
                                            type="radio"
                                            value={fd.value}
                                            checked={fd.value === feedbackRating}
                                            onChange={(e) => setFeedbackRating(Number(e.target.value))}
                                            onMouseEnter={() => setHovered(fd.value)}
                                            onMouseLeave={() => setHovered(null)}
                                            className="opacity-0 absolute inset-0 w-full h-full z-10 cursor-pointer"
                                            required
                                        />
                                        <Image
                                            src={fd.value <= (hovered ?? feedbackRating) ? fd.iconOn : fd.iconOff}
                                            alt={`Rating ${fd.value}`}
                                            width={50}
                                            height={50}
                                        />
                                    </label>
                                ))}
                            </div>

                            {/* Textarea */}
                            <div className="w-full flex flex-col gap-1 text-neutral-700">
                                <label htmlFor="commentField" className="text-center text-sm">
                                    Jelaskan alasan dari nilai yang Anda berikan
                                </label>
                                <textarea
                                    id="commentField"
                                    className="p-3 border border-gray-300 rounded-md min-h-[100px]"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    required
                                />
                            </div>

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
