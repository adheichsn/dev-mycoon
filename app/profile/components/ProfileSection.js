'use client';

import { useEffect, useState } from 'react';
import EditModal from '../modal/EditModal';
import { FaPen } from 'react-icons/fa';
import CircularProgress from '@mui/material/CircularProgress';

export default function ProfileSection() {
    const [open, setOpen] = useState(false);
    const [profile, setProfile] = useState(null);

    useEffect(() => {
        fetch('/api/users/profile')
            .then((res) => res.json())
            .then((data) => setProfile(data));
    }, []);

    const handleSave = async (updatedData) => {
        await fetch('/api/users/profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedData),
        });

        setProfile(updatedData);
        setOpen(false);

        window.location.reload();
    };

    if (!profile) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
                <CircularProgress color='error' size={70}/>
            </div>
        );
    }

    return (
        <div>
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-semibold text-lg">Profile</h3>
                <button onClick={() => setOpen(true)} className="p-2 bg-red-100 text-red-600 rounded">
                    <FaPen size={14} />
                </button>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
                {Object.entries(profile).map(([key, val]) => (
                    <div key={key}>
                        <div className="text-gray-500 capitalize">{key.replace(/_/g, ' ')}</div>
                        <div className="font-semibold">{val || '-'}</div>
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
