import Image from "next/image";
import React from "react";

const navigation = {
    support: [
        { name: "Pricing", href: "subscription" },
        { name: "Documentation", href: process.env.DOCUMENTATION_APP_URL },
        // { name: "Guides", href: "#" },
        // { name: "API Status", href: "#" },
    ],
    company: [
        { name: "About", href: "about" },
        // { name: "Blog", href: "blog" },
        // { name: "Jobs", href: "#" },
        // { name: "Press", href: "#" },
        // { name: "Partners", href: "#" },
    ],
    legal: [
        // { name: "Claim", href: "#" },
        { name: "Privacy & Terms", href: "/privacy" },
        { name: "FAQ", href: "#" },
    ],
};

const Footer = () => {
    return (
        <footer className="w-full mt-10 bg-white">
            <div className="mx-auto py-10 lg:py-10 md:grid md:grid-cols-2 max-w-7xl gap-8 md:gap-20 px-6 lg:px-8 md:items-center text-sm lg:text-base">
                <div className="flex flex-col gap-6">
                    <Image
                        src="/image/zendo-logo.png"
                        alt="S"
                        width={150}
                        height={150}
                        className="h-14 w-max m-0"
                    />
                    <p>
                        Game-based learning interaktif untuk membantumu menguasai consultative selling secara praktis, 
                        seru, dan aplikatif – dirancang khusus untuk AM & HOTD Telkom.
                    </p>
                    <div className="bg-accent h-0.5"></div>
                    <div>
                        <p>Contact us</p>
                        <p className="text-black font-bold">
                            <a
                                href="mailto:smarteye.id@gmail.com"
                                className="hover:text-primary"
                            >
                                smarteye.id@gmail.com
                            </a>
                            {" "}
                            /{" "}
                            <a
                                href="https://wa.me/6285283229847"
                                className="hover:text-primary"
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                +62 852-8322-9847 - WhatsApp and call
                            </a>
                        </p>
                    </div>
                </div>
                <div className="mt-8 md:mt-0">
                    <div className="mt-16 grid grid-cols-3 gap-8 xl:col-span-2 xl:mt-0 ">
                        <div>
                            <h3 className="font-semibold leading-6 text-gray-900">Support</h3>
                            <ul role="list" className="mt-6 space-y-4">
                                {navigation.support.map((item) => (
                                    <li key={item.name}>
                                        <a
                                            href={item.href}
                                            className="leading-6 text-gray-600 hover:text-gray-900"
                                        >
                                            {item.name}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div>
                            <h3 className="font-semibold leading-6 text-gray-900">Company</h3>
                            <ul role="list" className="mt-6 space-y-4">
                                {navigation.company.map((item) => (
                                    <li key={item.name}>
                                        <a
                                            href={item.href}
                                            className="leading-6 text-gray-600 hover:text-gray-900"
                                        >
                                            {item.name}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div>
                            <h3 className="font-semibold leading-6 text-gray-900">Legal</h3>
                            <ul role="list" className="mt-6 space-y-4">
                                {navigation.legal.map((item) => (
                                    <li key={item.name}>
                                        <a
                                            href={item.href}
                                            className="leading-6 text-gray-600 hover:text-gray-900"
                                        >
                                            {item.name}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default Footer;