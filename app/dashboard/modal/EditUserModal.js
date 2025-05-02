'use client';
import { useState } from "react";

export default function EditUserModal({ user, onClose, onSaved }) {
    const [formData, setFormData] = useState({
        name: user.name,
        email: user.email,
        role: user.role,
        username: user.username || '',
        location: user.location || '',
        job_position: user.job_position || ''
    });

    const handleChange = (e) => {
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        await fetch(`/api/users/${user.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(formData)
        });
        onSaved(); // Refresh user list
        onClose(); // Close modal
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-md w-full max-w-md">
                <h2 className="text-lg font-semibold mb-4">Edit User</h2>
                <form onSubmit={handleSubmit} className="space-y-3">
                    <input name="name" value={formData.name} onChange={handleChange} className="w-full p-2 border" placeholder="Name" />
                    <input name="email" value={formData.email} onChange={handleChange} className="w-full p-2 border" placeholder="Email" />
                    <input name="username" value={formData.username} onChange={handleChange} className="w-full p-2 border" placeholder="Username" />
                    <input name="location" value={formData.location} onChange={handleChange} className="w-full p-2 border" placeholder="Location" />
                    <input name="job_position" value={formData.job_position} onChange={handleChange} className="w-full p-2 border" placeholder="Job Position" />
                    <select name="role" value={formData.role} onChange={handleChange} className="w-full p-2 border">
                        <option value="user">User</option>
                        <option value="admin">Admin</option>
                    </select>
                    <div className="flex justify-end gap-2 pt-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 bg-gray-400 text-white rounded">Cancel</button>
                        <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded">Save</button>
                    </div>
                </form>
            </div>
        </div>
    );
}
