'use client';

import { useSession } from 'next-auth/react';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import CircularProgress from '@mui/material/CircularProgress';
import Sidebar from './components/Sidebar';

export default function DashboardLayout({ children }) {
    const { data: session, status } = useSession();
    const router = useRouter();

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.replace('/pages/login?unauthorized=true');
        } else if (status === 'authenticated' && session.user.role !== 'admin') {
            router.replace('/pages/login');
        }
    }, [status, session, router]);

    if (status === 'loading' || (status === 'authenticated' && session.user.role !== 'admin')) {
        return (
            <div className="flex justify-center items-center min-h-screen">
                <CircularProgress color="error" />
            </div>
        );
    }

    return (
        <>
        <div className="flex min-h-screen bg-[#F2F2F2]">
            <Sidebar />
            <main className="flex-1 p-6">{children}</main>
        </div>
        </>
    );
}
