import Image from "next/image";
import React from "react";
import { MdEmail, MdPhone } from "react-icons/md";

const navigation = {
    legal: [
        { name: "Privacy & Terms", href: "/privacy" },
        { name: "FAQ", href: "#" },
    ],
};

const logoPaths = [
    "/logo/smarteye.svg",
    "/logo/marshall.png",
    "/image/mdl.png",
    "/image/corpu.png",
    "/logo/telkom.png",
];

const Footer = () => {
    return (
        <footer className="w-full mt-10 bg-gray-100">
            <div className="mx-auto py-10 max-w-7xl px-6 lg:px-8 text-sm lg:text-base">

                {/* Bagian Atas: Logo dan Konten */}
                <div className="flex flex-col lg:flex-row gap-10 lg:gap-20 items-start justify-between">

                    {/* Kiri: Logo + Deskripsi + Kontak */}
                    <div className="flex-1 flex flex-col gap-6">

                        {/* Logo: Responsive Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6 items-center">
                            {logoPaths.map((path, i) => (
                                <Image
                                    key={i}
                                    src={path}
                                    alt={`Logo ${i + 1}`}
                                    width={100}
                                    height={100}
                                    className="w-full h-auto object-contain"
                                />
                            ))}
                        </div>

                        <p>
                            <span className="font-bold text-red-600">KYUBI</span> adalah simulasi pembelajaran berbasis game yang dirancang khusus untuk para Account Manager (AM) dan Head of Territory Development (HOTD)
                            di Telkom melalui pengalaman belajar yang fun, praktis, dan relevan.
                        </p>
                        <p className="font-bold">
                            Jl. Gegerkalong Hilir, Kec. Sukasari, Kota Bandung.<br />
                            Jawa Barat, Indonesia.
                        </p>

                    </div>

                    {/* Kanan: Navigasi */}
                    <div className="flex-1 mt-8 lg:mt-0">
                        <div className="grid grid-cols-2 gap-8">
                            {/* Navigasi Legal */}
                            <div>
                                <h3 className="font-semibold text-gray-900">Legal</h3>
                                <ul className="mt-4 space-y-2">
                                    {navigation.legal.map((item) => (
                                        <li key={item.name}>
                                            <a
                                                href={item.href}
                                                className="text-gray-600 hover:text-gray-900"
                                            >
                                                {item.name}
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            {/* Hubungi Kami */}
                            <div>
                                <h3 className="font-semibold text-gray-900">Hubungi Kami</h3>
                                <ul className="mt-4 space-y-3 text-gray-800">
                                    <li className="flex items-center gap-2">
                                        <MdEmail className="text-xl text-gray-700" />
                                        <a
                                            href="mailto:telkomcorpu@telkom.co.id"
                                            className="hover:text-primary"
                                        >
                                            telkomcorpu@telkom.co.id
                                        </a>
                                    </li>
                                    <li className="flex items-center gap-2">
                                        <MdPhone className="text-xl text-gray-700" />
                                        <a
                                            href="https://wa.me/628119511001"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="hover:text-primary"
                                        >
                                            +62 8119 511 001
                                        </a>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </footer>
    );
};

export default Footer;
