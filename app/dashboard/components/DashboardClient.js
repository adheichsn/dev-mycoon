'use client';

import { useState, useEffect } from "react";
import EditUserModal from "../modal/EditUserModal";
import ManageBadgeModal from "../modal/ManageBadgeModal";
import ConfirmModal from "../modal/ConfirmModal";

export default function DashboardClient() {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedUser, setSelectedUser] = useState(null);
    const [modalType, setModalType] = useState(null); // 'edit' | 'badges'
    const [confirmUserId, setConfirmUserId] = useState(null);

    useEffect(() => {
        fetch("/api/users")
            .then(async res => {
                if (!res.ok) {
                    console.error("Failed to fetch users");
                    return [];
                }
                return res.json();
            })
            .then(data => {
                setUsers(data);
                setLoading(false);
            });
    }, []);

    const handleDelete = async (id) => {
        setConfirmUserId(id);
    };

    const confirmDelete = async () => {
        if (!confirmUserId) return;
        await fetch(`/api/users/${confirmUserId}`, { method: "DELETE" });
        setUsers(prev => prev.filter(u => u.id !== confirmUserId));
        setConfirmUserId(null);
    };

    const openModal = (user, type) => {
        setSelectedUser(user);
        setModalType(type);
    };

    const closeModal = () => {
        setSelectedUser(null);
        setModalType(null);
    };

    const updateUserList = () => {
        fetch("/api/users")
            .then(res => res.json())
            .then(data => setUsers(data));
    };

    return (
        <div className="overflow-x-auto">
            <table className="table-auto border w-full">
                <thead>
                    <tr className="bg-gray-200">
                        <th className="p-2">Name</th>
                        <th className="p-2">Email</th>
                        <th className="p-2">Role</th>
                        <th className="p-2">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {users.map(user => (
                        <tr key={user.id} className="border-t">
                            <td className="p-2">{user.name}</td>
                            <td className="p-2">{user.email}</td>
                            <td className="p-2">{user.role}</td>
                            <td className="p-2 flex gap-2">
                                <button
                                    onClick={() => openModal(user, 'edit')}
                                    className="bg-blue-500 text-white px-2 py-1 rounded hover:bg-blue-600 transition"
                                >
                                    Edit
                                </button>
                                <button
                                    onClick={() => handleDelete(user.id)}
                                    className="bg-red-500 text-white px-2 py-1 rounded hover:bg-red-600 transition"
                                >
                                    Delete
                                </button>
                                <button
                                    onClick={() => openModal(user, 'badges')}
                                    className="bg-yellow-500 text-white px-2 py-1 rounded hover:bg-yellow-600 transition"
                                >
                                    Badges
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            {/* Modals */}
            {modalType === "edit" && selectedUser && (
                <EditUserModal user={selectedUser} onClose={closeModal} onSaved={updateUserList} />
            )}
            {modalType === "badges" && selectedUser && (
                <ManageBadgeModal user={selectedUser} onClose={closeModal} />
            )}
            {confirmUserId && (
                <ConfirmModal
                    message="Are you sure you want to delete this user?"
                    onConfirm={confirmDelete}
                    onCancel={() => setConfirmUserId(null)}
                />
            )}
        </div>
    );
}
