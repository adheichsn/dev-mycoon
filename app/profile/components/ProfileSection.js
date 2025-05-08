'use client';

import { useEffect, useState } from 'react';
import { getSession } from 'next-auth/react';
import EditModal from '../modal/EditModal';
import { FaPen } from 'react-icons/fa';
import CircularProgress from '@mui/material/CircularProgress';

export default function ProfileSection() {
    const [open, setOpen] = useState(false);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    const fetchProfile = async () => {
        try {
            const session = await getSession();
            const token = session?.user?.token;

            const res = await fetch('/api/users/profile', {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            const data = await res.json();
            if (res.ok) {
                setProfile(data);
            } else {
                console.error('Gagal ambil profile:', data.error);
            }
        } catch (err) {
            console.error('Gagal fetch profile:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProfile();
    }, []);

    const handleSave = async (updatedData) => {
        try {
            const session = await getSession();
            const token = session?.user?.token;

            const res = await fetch('/api/users/profile', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(updatedData),
            });

            if (res.ok) {
                setProfile(updatedData);
                setOpen(false);
                window.location.reload(); // optional: replace with fetchProfile() if reload not preferred
            } else {
                const err = await res.json();
                console.error('Gagal update profile:', err.error);
            }
        } catch (err) {
            console.error('Gagal update profile:', err);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-[50vh]">
                <CircularProgress color="error" size={70} />
            </div>
        );
    }

    if (!profile || typeof profile !== 'object') {
        return (
            <div className="text-center text-red-500 mt-10">
                Gagal memuat data profil.
            </div>
        );
    }

    // Field yang ingin ditampilkan saja
    const visibleFields = {
        name: 'Name',
        username: 'Username',
        email: 'Email',
        location: 'Location',
        job_position: 'Job Position',
        trex: 'Trex',
        division_name: 'Division Name',
        witel_name: 'Witel Name'
    };

    return (
        <div>
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-semibold text-lg">Profile</h3>
                <button onClick={() => setOpen(true)} className="p-2 bg-red-100 text-red-600 rounded">
                    <FaPen size={14} />
                </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
                {Object.entries(visibleFields).map(([key, label]) => (
                    <div key={key}>
                        <div className="text-gray-500">{label}</div>
                        <div className="font-semibold">{profile[key] || '-'}</div>
                    </div>
                ))}
            </div>

            {open && (
                <EditModal
                    title="Edit Profile"
                    data={profile}
                    onClose={() => setOpen(false)}
                    onSave={handleSave}
                />
            )}
        </div>
    );
}
