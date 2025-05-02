/* eslint-disable @next/next/no-img-element */
'use client';
import { useEffect, useState } from "react";
import CircularProgress from '@mui/material/CircularProgress';

export default function ManageBadgeModal({ user, onClose }) {
    const [badges, setBadges] = useState([]);
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);

    const showToast = (message, type = "success") => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3000);
    };

    useEffect(() => {
        const loadBadges = async () => {
            try {
                const res = await fetch("/api/badges");
                if (!res.ok) throw new Error("Failed to load badges");
                const data = await res.json();
                const userBadges = await fetch(`/api/users/${user.id}/badges/status`).then(r => r.json());
                const ownedIds = new Set(userBadges.filter(b => b.owned).map(b => b.id));
                setBadges(data.map(b => ({ ...b, owned: ownedIds.has(b.id) })));
            } catch (err) {
                showToast("Error loading badges", "error");
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        loadBadges();
    }, [user.id]);

    const toggleBadge = async (badgeId) => {
        const badge = badges.find(b => b.id === badgeId);
        const alreadyAssigned = badge.owned;
        const method = alreadyAssigned ? "DELETE" : "POST";
        const endpoint = alreadyAssigned
            ? `/api/users/${user.id}/badges/${badgeId}`
            : `/api/users/${user.id}/badges`;

        const payload = method === "POST" ? { badgeLabel: badge.label } : null;

        try {
            const res = await fetch(endpoint, {
                method,
                headers: { "Content-Type": "application/json" },
                body: payload ? JSON.stringify(payload) : null
            });
            if (!res.ok) throw new Error(await res.text());
            showToast(`${badge.label} ${alreadyAssigned ? "removed" : "assigned"} successfully`);
            setBadges(prev =>
                prev.map(b => b.id === badgeId ? { ...b, owned: !alreadyAssigned } : b)
            );
        } catch (err) {
            showToast(`Failed to ${alreadyAssigned ? "remove" : "assign"} badge`, "error");
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-md w-full max-w-4xl shadow-lg relative">
                <h2 className="text-lg font-bold mb-6 text-center">Manage Badges for {user.name}</h2>

                {loading ? (
                    <CircularProgress color='error' size={70} />
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 max-h-[500px] overflow-y-auto">
                        {badges.map(badge => (
                            <div
                                key={badge.id}
                                className="border rounded-lg p-4 text-center shadow-sm hover:shadow-md transition duration-200"
                            >
                                <img src={badge.image_url} alt={badge.label} className="w-16 h-16 mx-auto mb-3 object-contain" />
                                <h3 className="font-semibold text-base">{badge.label}</h3>
                                <p className="text-sm text-gray-600 mb-4">{badge.description}</p>
                                <button
                                    onClick={() => toggleBadge(badge.id)}
                                    className={`w-full py-2 rounded font-semibold transition ${badge.owned ? "bg-red-500 hover:bg-red-600" : "bg-green-500 hover:bg-green-600"
                                        } text-white`}
                                >
                                    {badge.owned ? "Remove" : "Assign"}
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                <div className="flex justify-end mt-6">
                    <button
                        onClick={onClose}
                        className="px-5 py-2 bg-gray-500 hover:bg-gray-600 text-white font-medium rounded transition"
                    >
                        Close
                    </button>
                </div>

                {toast && (
                    <div className={`absolute top-4 left-1/2 transform -translate-x-1/2 px-4 py-2 rounded text-white ${toast.type === "success" ? "bg-green-600" : "bg-red-600"
                        }`}>
                        {toast.message}
                    </div>
                )}
            </div>
        </div>
    );
}
