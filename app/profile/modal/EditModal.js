'use client';

import { useState, useEffect } from 'react';

export default function EditModal({ title, onClose, data, onSave }) {
    const [form, setForm] = useState({
        id: data.id,
        name: data.name || '',
        email: data.email || '',
        username: data.username || '',
        location: data.location || '',
        job_position: data.job_position || '',
        trex: data.trex || '',
        division_id: data.division_id || '',
        witel_id: data.witel_id || ''
    });

    const [divisions, setDivisions] = useState([]);
    const [witels, setWitels] = useState([]);

    useEffect(() => {
        const fetchDivisions = async () => {
            const res = await fetch('/api/users/divisions');
            const data = await res.json();
            setDivisions(data);
        };
        fetchDivisions();
    }, []);

    useEffect(() => {
        if (form.division_id) {
            const fetchWitels = async () => {
                const res = await fetch(`/api/users/witels?division_id=${form.division_id}`);
                const data = await res.json();
                setWitels(data);
            };
            fetchWitels();
        } else {
            setWitels([]);
            setForm((prev) => ({ ...prev, witel_id: '' }));
        }
    }, [form.division_id]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.name || !form.username) {
            alert("Name and Username are required.");
            return;
        }

        try {
            await onSave(form);
            onClose();
        } catch (err) {
            console.error("Failed to update profile:", err);
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 px-4">
            <div className="bg-white p-6 rounded-lg w-full max-w-md shadow-lg">
                <h2 className="text-xl font-semibold mb-6">{title}</h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                    {[
                        { label: "Name", name: "name", readOnly: false, required: true },
                        { label: "Email", name: "email", readOnly: false },
                        { label: "Username", name: "username", readOnly: false, required: true },
                        { label: "Location", name: "location", readOnly: false },
                        { label: "Job Position", name: "job_position", readOnly: false },
                        { label: "Trex", name: "trex", readOnly: false },
                    ].map(({ label, name, readOnly, required }) => (
                        <div key={name}>
                            <label className="block text-sm mb-1">{label}</label>
                            <input
                                name={name}
                                value={form[name]}
                                onChange={handleChange}
                                readOnly={readOnly}
                                required={required}
                                className={`w-full p-2 border rounded ${readOnly ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                            />
                        </div>
                    ))}

                    <div>
                        <label className="block text-sm mb-1">Division</label>
                        <select
                            name="division_id"
                            value={form.division_id}
                            onChange={handleChange}
                            className="w-full p-2 border rounded"
                        >
                            <option value="">Select Division</option>
                            {divisions.map((div) => (
                                <option key={div.id} value={div.id}>{div.name}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm mb-1">Witel</label>
                        <select
                            name="witel_id"
                            value={form.witel_id}
                            onChange={handleChange}
                            className="w-full p-2 border rounded"
                        >
                            <option value="">Select Witel</option>
                            {witels.map((witel) => (
                                <option key={witel.id} value={witel.id}>{witel.name}</option>
                            ))}
                        </select>
                    </div>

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
