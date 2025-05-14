'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import {
    Box,
    CircularProgress,
    Drawer,
    IconButton,
    useMediaQuery,
    useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import SidebarMenu from './components/SidebarMenu';
import ProfileSection from './components/ProfileSection';
import AchievementSection from './components/AchievementSection';
import Footer from '../components/Footer';
import SettingSection from './components/SettingSection';
import { useSearchParams } from 'next/navigation';

export default function ProfilePages() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [tab, setTab] = useState('profile');
    const [drawerOpen, setDrawerOpen] = useState(false);
    const searchParams = useSearchParams();

    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    
    const handleTabChange = (newTab) => {
    setTab(newTab);
    router.push(`/profile?page=${newTab}`);
    };

    useEffect(() => {
        const pageTab = searchParams.get('page');
        if (pageTab === 'achievement' || pageTab === 'setting' || pageTab === 'profile') {
            setTab(pageTab);
        }
    }, [searchParams]);

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/pages/login');
        }
    }, [status, router]);

    if (status === 'loading') {
        return (
            <Box className="h-screen flex justify-center items-center">
                <CircularProgress color="error" size={70} />
            </Box>
        );
    }

    if (status !== 'authenticated') return null;

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: '#f5f5f5', display: 'flex' }}>
            {/* Sidebar for desktop */}
            {!isMobile && <SidebarMenu tab={tab} setTab={handleTabChange} />}

            {/* Drawer for mobile */}
            {isMobile && (
                <>
                    <IconButton
                        onClick={() => setDrawerOpen(true)}
                        sx={{ position: 'fixed', top: 16, left: 16, zIndex: 1200 }}
                    >
                        <MenuIcon />
                    </IconButton>
                    <Drawer
                        anchor="left"
                        open={drawerOpen}
                        onClose={() => setDrawerOpen(false)}
                    >
                        <SidebarMenu
                            tab={tab}
                            setTab={(newTab) => {
                                handleTabChange(newTab);
                                setDrawerOpen(false);
                            }}
                        />
                    </Drawer>
                </>
            )}

            {/* Main Content */}
            <Box
                flex={1}
                p={{ xs: 3, sm: 6 }}
                mt={isMobile ? 10 : 0}
                sx={{
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                }}
            >
                {tab === 'profile' && <ProfileSection />}
                {tab === 'achievement' && <AchievementSection />}
                {tab === 'setting' && <SettingSection />}
                <Footer />
            </Box>
        </Box>
    );

}
