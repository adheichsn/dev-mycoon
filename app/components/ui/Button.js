export function Button({ children, onClick, className = "" }) {
    return (
        <button
            onClick={onClick}
            className={`px-4 py-2 bg-[#269AA7] text-white rounded-md hover:bg-[#1E2852] transition ${className}`}
        >
            {children}
        </button>
    );
}