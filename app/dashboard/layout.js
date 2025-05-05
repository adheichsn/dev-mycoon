'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import CircularProgress from '@mui/material/CircularProgress';
import Sidebar from './components/Sidebar';
import AppBar from './components/Appbar';

export default function DashboardLayout({ children }) {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [mobileOpen, setMobileOpen] = useState(false);

    const handleDrawerToggle = () => {
        setMobileOpen(!mobileOpen);
    };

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
        <div className="flex min-h-screen bg-[#F2F2F2]">
            <Sidebar mobileOpen={mobileOpen} handleDrawerToggle={handleDrawerToggle} />
            <div className="flex-1 flex flex-col">
                <AppBar handleDrawerToggle={handleDrawerToggle} />
                <main className="mt-[64px] p-6">{children}</main>
            </div>
        </div>
    );
}
