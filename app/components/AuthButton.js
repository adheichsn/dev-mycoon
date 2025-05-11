'use client';
import Link from 'next/link';

export default function AuthButtons() {
    return (
        <div className="flex flex-col md:flex-row items-center gap-2">
            <Link href="/pages/login" className="text-white bg-red-700 hover:bg-red-800 focus:ring-4 focus:outline-none focus:ring-red-300 font-medium rounded-lg text-base px-4 py-2 transition-all">
                Masuk
            </Link>
        </div>
    );
}
