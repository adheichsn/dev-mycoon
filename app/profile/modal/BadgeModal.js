/* eslint-disable @next/next/no-img-element */
'use client';

export default function BadgeModal({ badge, onClose }) {
    if (!badge) return null;

    return (
        <div className="fixed inset-0 z-50 bg-black bg-opacity-50 flex items-center justify-center animate-fade-in">
            <div className="bg-white rounded-lg shadow-xl p-6 max-w-sm w-full relative">
                {/* Close Button */}
                <button
                    onClick={onClose}
                    className="absolute top-2 right-2 text-gray-400 hover:text-red-500 text-xl"
                >
                    &times;
                </button>

                {/* Content */}
                <div className="text-center">
                    <img
                        src={badge.image_url}
                        alt={badge.label}
                        className={`w-24 h-24 mx-auto mb-4 ${badge.owned ? '' : 'grayscale opacity-50'}`}
                    />
                    <h2 className="text-xl font-semibold text-gray-800">{badge.label}</h2>
                    <p className="text-sm text-gray-600 mt-1">{badge.description}</p>

                    <div className="mt-5">
                        <span
                            className={`inline-block px-3 py-1 rounded-full text-xs font-medium
                                ${badge.owned
                                    ? 'bg-green-100 text-green-700'
                                    : 'bg-gray-200 text-gray-500'}`}
                        >
                            {badge.owned ? 'Unlocked' : 'Locked'}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
