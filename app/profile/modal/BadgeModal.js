/* eslint-disable @next/next/no-img-element */
'use client';
export default function BadgeModal({ badge, onClose }) {
    if (!badge) return null;

    return (
        <div className="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-center justify-center">
            <div className="bg-white rounded-lg p-6 max-w-sm w-full relative">
                <button onClick={onClose} className="absolute top-2 right-2 text-gray-400 hover:text-black">
                    ✕
                </button>
                <div className="text-center">
                    <img
                        src={badge.image_url}
                        alt={badge.label}
                        className={`w-24 h-24 mx-auto ${badge.owned ? '' : 'grayscale opacity-40'}`}
                    />
                    <h2 className="text-lg font-semibold mt-4">{badge.label}</h2>
                    <p className="text-sm text-gray-600">{badge.description}</p>
                    <span className={`inline-block mt-4 text-sm px-3 py-1 rounded-full 
                        ${badge.owned ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-500'}`}>
                        {badge.owned ? 'Unlocked' : 'Locked'}
                    </span>
                </div>
            </div>
        </div>
    );
}
