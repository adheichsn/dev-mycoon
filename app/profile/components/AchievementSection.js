/* eslint-disable @next/next/no-img-element */
'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import BadgeModal from './modal/BadgeModal';

export default function AchievementSection() {
    const [badges, setBadges] = useState([]);
    const [selectedBadge, setSelectedBadge] = useState(null);
    const { data: session } = useSession();
    const userId = session?.user?.id;

    useEffect(() => {
        const fetchBadges = async () => {
            const res = await fetch(`/api/users/${userId}/badges/status`);
            if (!res.ok) {
                const errText = await res.text();
                console.error("Badge fetch error:", res.status, errText);
                return;
            }
            const data = await res.json();
            setBadges(data);
        };

        if (userId) fetchBadges();
    }, [userId]);

    const ownedBadges = badges.filter(b => b.owned);
    const lockedBadges = badges.filter(b => !b.owned);

    return (
        <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
            <h2 className="text-xl font-bold">Badges</h2>

            {/* Owned */}
            {ownedBadges.length > 0 && (
                <div className="flex flex-wrap gap-8">
                    {ownedBadges.map((badge, idx) => (
                        <div
                            key={idx}
                            className="text-center w-40 cursor-pointer"
                            onClick={() => setSelectedBadge(badge)}
                        >
                            <img src={badge.image_url} alt={badge.label} className="w-24 h-24 mx-auto" />
                            <p className="mt-2 font-semibold">{badge.label}</p>
                            <p className="text-sm text-gray-500">{badge.description}</p>
                        </div>
                    ))}
                </div>
            )}

            {/* Locked */}
            {lockedBadges.length > 0 && (
                <>
                    <h3 className="text-md font-semibold text-black mt-8">Locked Badges</h3>
                    <div className="flex flex-wrap gap-8">
                        {lockedBadges.map((badge, idx) => (
                            <div
                                key={idx}
                                className="text-center w-40 cursor-pointer opacity-50"
                                onClick={() => setSelectedBadge(badge)}
                            >
                                <img src={badge.image_url} alt={badge.label} className="w-24 h-24 mx-auto grayscale" />
                                <p className="mt-2 font-semibold">{badge.label}</p>
                                <p className="text-sm text-gray-500">{badge.description}</p>
                            </div>
                        ))}
                    </div>
                </>
            )}

            {/* Badge Modal */}
            {selectedBadge && (
                <BadgeModal badge={selectedBadge} onClose={() => setSelectedBadge(null)} />
            )}
        </div>
    );
}
