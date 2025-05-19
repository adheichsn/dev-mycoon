'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import UserMenu from './UserMenu';
import AuthButtons from './AuthButton';

export default function Navbar() {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const { data: session, status } = useSession();
    const pathname = usePathname();

    const isSimulationPage = pathname === '/simulation';
    const [showNavbar, setShowNavbar] = useState(false);
    const [lastScrollY, setLastScrollY] = useState(0);

    useEffect(() => {
        if (!isSimulationPage) return;

        const handleScroll = () => {
            const currentScrollY = window.scrollY;

            if (currentScrollY > lastScrollY && currentScrollY > 100) {
                setShowNavbar(true);
            } else {
                setShowNavbar(false);
            }

            setLastScrollY(currentScrollY);
        };

        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, [isSimulationPage, lastScrollY]);

    return (
        <nav
            className={`bg-white fixed w-full z-20 top-0 start-0 border-b border-gray-300 shadow-sm transition-transform duration-300 ${
                isSimulationPage ? (showNavbar ? 'translate-y-0' : '-translate-y-full') : ''
            }`}
        >
            <div className="max-w-screen-xl flex flex-wrap items-center justify-between mx-auto p-4">
                {/* Logo */}
                <Link href="/" className="flex items-center space-x-3">
                    <Image
                        src="/image/mycoon-logo.png"
                        width={130}
                        height={130}
                        alt="myCoon Logo"
                        priority
                    />
                </Link>

                {/* Mobile Menu Button */}
                <button
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                    type="button"
                    className="inline-flex items-center p-2 w-10 h-10 justify-center text-sm text-gray-500 rounded-lg md:hidden"
                >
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

                {/* Desktop Menu */}
                <div className={`${isMenuOpen ? 'block' : 'hidden'} w-full md:flex md:w-auto md:items-center`}>
                    <div className="flex flex-col md:flex-row md:space-x-4 items-center">
                        {status !== 'loading' && session ? (
                            <div className="flex items-center gap-3">
                                <div className="text-right hidden md:block">
                                    <p className="text-sm font-semibold text-gray-800">{session.user?.name}</p>
                                    <p className="text-xs bg-red-100 text-red-600 rounded px-2 py-0.5 inline-block">
                                        {session.user?.division}
                                    </p>
                                </div>
                                <UserMenu user={session.user} />
                            </div>
                        ) : (
                            <AuthButtons />
                        )}
                    </div>
                </div>
            </div>
        </nav>
    );
}
