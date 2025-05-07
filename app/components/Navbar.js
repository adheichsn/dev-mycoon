'use client';
import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { signOut, useSession } from 'next-auth/react';

export default function Navbar() {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const { data: session, status } = useSession();

    const toggleMenu = () => {
        setIsMenuOpen(prev => !prev);
    };

    return (
        <nav className="bg-white fixed w-full z-20 top-0 start-0 border-b border-gray-300 shadow-sm">
            <div className="max-w-screen-xl flex flex-wrap items-center justify-between mx-auto p-4">
                {/* Logo */}
                <Link href="/" className="flex items-center space-x-3 rtl:space-x-reverse">
                    <Image
                        src="/image/mycoon-logo.png"
                        width={130}
                        height={130}
                        alt="zendo Logo"
                        priority
                    />
                </Link>

                {/* Mobile Hamburger */}
                <button
                    onClick={toggleMenu}
                    type="button"
                    className="inline-flex items-center p-2 w-10 h-10 justify-center text-sm text-gray-500 rounded-lg md:hidden hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-200"
                    aria-controls="navbar-default"
                    aria-expanded={isMenuOpen}
                >
                    <span className="sr-only">Open main menu</span>
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 17 14">
                        <path
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M1 1h15M1 7h15M1 13h15"
                        />
                    </svg>
                </button>

                {/* Menu */}
                <div
                    className={`${isMenuOpen ? 'block' : 'hidden'} w-full md:flex md:w-auto md:items-center md:space-x-4 md:order-2`}
                    id="navbar-default"
                >
                    <div className="flex flex-col p-4 md:p-0 md:flex-row md:space-x-4 items-center">
                        {status === 'loading' ? null : session ? (
                            <>
                                <Link href="/profile" className="flex items-center space-x-2 hover:underline">
                                    <Image
                                        src={
                                            session.user?.profile_picture
                                                ? `/uploads/${session.user.profile_picture}`
                                                : '/Defaultavatar.png'
                                        }
                                        width={35}
                                        height={35}
                                        alt="Profile"
                                        className="rounded-full object-cover border"
                                    />
                                    <span className="text-sm font-medium text-gray-800">
                                        {session.user?.name || 'User'}
                                    </span>
                                </Link>
                                <button
                                    onClick={() => signOut()}
                                    className="text-white bg-red-600 hover:bg-red-700 focus:ring-4 focus:outline-none focus:ring-red-300 font-medium rounded-lg text-sm px-4 py-2 transition-all"
                                >
                                    Logout
                                </button>
                            </>
                        ) : (
                            <>
                                <Link href="/pages/register" className="text-red-700 border border-red-700 hover:bg-red-700 hover:text-white focus:ring-4 focus:outline-none focus:ring-red-300 font-medium rounded-lg text-base px-4 py-2 transition-all mb-2 md:mb-0">
                                    Register
                                </Link>
                                <Link href="/pages/login" className="text-white bg-red-700 hover:bg-red-800 focus:ring-4 focus:outline-none focus:ring-red-300 font-medium rounded-lg text-base px-4 py-2 transition-all">
                                    Login
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </nav>
    );
}
