'use client';
import { useState } from 'react';

export default function EditModal({ title, onClose, data, onSave }) {
    const [form, setForm] = useState({ ...data });

    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave(form);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-lg w-full max-w-md">
                <h2 className="text-lg font-bold mb-4">{title}</h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                    {Object.entries(form).map(([key, val]) => (
                        <div key={key}>
                            <label className="text-sm text-gray-600 capitalize">{key.replace(/_/g, ' ')}</label>
                            <input
                                name={key}
                                value={val || ''}
                                onChange={handleChange}
                                className="w-full p-2 border rounded"
                            />
                        </div>
                    ))}
                    <div className="flex justify-end space-x-2 mt-4">
                        <button type="button" onClick={onClose} className="text-sm px-4 py-2 border rounded">
                            Cancel
                        </button>
                        <button type="submit" className="text-sm px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded">
                            Save
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
