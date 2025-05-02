'use client';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import ProfileSection from './components/ProfileSection';
import AchievementSection from './AchievementSection';
import CircularProgress from '@mui/material/CircularProgress';

export default function ProfilePages() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [tab, setTab] = useState('profile');

    // Redirect user yang belum login
    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/pages/login');
        }
    }, [status, router]);

    if (status === 'loading') {
        return (
            <div className="h-screen flex justify-center items-center">
                <CircularProgress color='error' size={70}/>
            </div>
        );
    }

    // Jika sudah login, tampilkan halaman profile
    if (status === 'authenticated') {
        return (
            <div className="max-w-5xl mx-auto py-10 px-4">
                {/* Tab Navigation */}
                <div className="flex space-x-6 mb-6 text-sm font-medium">
                    {['profile', 'contact', 'achievement'].map((item) => (
                        <button
                            key={item}
                            onClick={() => setTab(item)}
                            className={`pb-2 capitalize ${
                                tab === item ? 'border-b-2 border-red-500 text-black' : 'text-gray-500'
                            }`}
                        >
                            {item}
                        </button>
                    ))}
                </div>

                {/* Tab Content */}
                {tab === 'profile' && <ProfileSection />}
                {tab === 'achievement' && <AchievementSection />}
            </div>
        );
    }

    return null;
}
