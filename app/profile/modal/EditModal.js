'use client';
import { useState } from 'react';

export default function EditModal({ title, onClose, data, onSave }) {
    const [form, setForm] = useState({ ...data });

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave(form);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 px-4">
            <div className="bg-white p-6 rounded-lg w-full max-w-md shadow-lg">
                <h2 className="text-xl font-semibold mb-6">{title}</h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                    {Object.entries(form).map(([key, val]) => {
                        const isReadOnly = key === 'name' || key === 'email';
                        return (
                            <div key={key}>
                                <label className="text-sm text-gray-600 capitalize block mb-1">
                                    {key.replace(/_/g, ' ')}
                                </label>
                                <input
                                    name={key}
                                    value={val || ''}
                                    onChange={handleChange}
                                    readOnly={isReadOnly}
                                    className={`w-full p-2 border rounded ${
                                        isReadOnly ? 'bg-gray-100 cursor-not-allowed' : ''
                                    }`}
                                />
                            </div>
                        );
                    })}
                    <div className="flex justify-end space-x-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 border rounded text-gray-600 hover:bg-gray-100 transition"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition"
                        >
                            Save
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
