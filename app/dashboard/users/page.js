"use client";

import { useEffect, useState } from "react";
import EditUserModal from "../modal/EditUserModal";
import ConfirmDeleteDialog from "../modal/ConfirmDeleteDialog";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import IconButton from "@mui/material/IconButton";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import { DataGrid } from "@mui/x-data-grid";
import AddCircleIcon from "@mui/icons-material/AddCircle";
import AssignBadgeModal from "../modal/AssignBadgeModal";
import { useNotification } from "@/app/context/NotificationContext";

export default function UserManagementPage() {
    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [deleteUser, setDeleteUser] = useState(null);
    const [snackbar, setSnackbar] = useState({ open: false, message: "", severity: "success" });
    const [assignTarget, setAssignTarget] = useState(null);
    const { showNotification } = useNotification();

    const fetchUsers = async () => {
        const res = await fetch("/api/users", { credentials: "include" });
        const data = await res.json();
    
        // Fetch badges per user
        const usersWithBadges = await Promise.all(
            data.map(async (user) => {
                const badgeRes = await fetch(`/api/users/${user.id}/badges`);
                const badges = await badgeRes.json();
                return { ...user, badges };
            })
        );
    
        if (Array.isArray(usersWithBadges)) setUsers(usersWithBadges);
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    const confirmDelete = async () => {
        const res = await fetch(`/api/users/${deleteUser.id}`, { method: "DELETE" });
        if (res.ok) {
            setUsers((prev) => prev.filter((u) => u.id !== deleteUser.id));
            showNotification("User deleted", "success"); // ✅
        } else {
            const err = await res.json();
            showNotification("Failed to delete user: " + err.error, "error"); // ✅
        }
        setDeleteUser(null);
    };

    const showSnackbar = (message, severity) => {
        setSnackbar({ open: true, message, severity });
    };

    const columns = [
        { field: "name", headerName: "Name", flex: 1 },
        { field: "email", headerName: "Email", flex: 1.5 },
        { field: "role", headerName: "Role", flex: 1 },
        { field: "username", headerName: "Username", flex: 1 },
        { field: "location", headerName: "Location", flex: 1 },
        { field: "job_position", headerName: "Job Position", flex: 1 },
        {
            field: "badges",
            headerName: "Badges",
            flex: 2,
            renderCell: (params) => (
                <div className="flex flex-wrap gap-1">
                    {(params.row.badges || []).map((badge) => (
                        <span
                            key={badge.id}
                            className="bg-green-100 text-green-800 text-xs px-2 py-1 rounded"
                        >
                            {badge.label}
                        </span>
                    ))}
                </div>
            ),
        },
        {
            field: "actions",
            headerName: "Actions",
            flex: 1,
            sortable: false,
            renderCell: (params) => (
                <div className="flex gap-1">
                    <IconButton onClick={() => setSelectedUser(params.row)} color="primary">
                        <EditIcon />
                    </IconButton>
                    <IconButton onClick={() => setDeleteUser(params.row)} color="error">
                        <DeleteIcon />
                    </IconButton>
                    <IconButton onClick={() => setAssignTarget(params.row)} color="success">
                        <AddCircleIcon />
                    </IconButton>
                </div>
            ),
        },
    ];

    return (
        <div>
            <h2 className="text-xl font-bold mb-4">User Management</h2>
            <div style={{ height: 500, width: "100%" }}>
                <DataGrid
                    rows={users}
                    columns={columns}
                    getRowId={(row) => row.id}
                    pageSize={10}
                    rowsPerPageOptions={[10, 25, 50]}
                    disableSelectionOnClick
                />
            </div>

            {selectedUser && (
                <EditUserModal
                    user={selectedUser}
                    onClose={() => setSelectedUser(null)}
                    onUpdate={fetchUsers}
                />
            )}

            {deleteUser && (
                <ConfirmDeleteDialog
                    open={!!deleteUser}
                    onClose={() => setDeleteUser(null)}
                    onConfirm={confirmDelete}
                    user={deleteUser}
                />
            )}

            {assignTarget && (
                <AssignBadgeModal
                    user={assignTarget}
                    onClose={() => setAssignTarget(null)}
                    onAssigned={fetchUsers}
                />
            )}

            <Snackbar
                open={snackbar.open}
                autoHideDuration={3000}
                onClose={() => setSnackbar({ ...snackbar, open: false })}
                anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
            >
                <Alert
                    severity={snackbar.severity}
                    onClose={() => setSnackbar({ ...snackbar, open: false })}
                >
                    {snackbar.message}
                </Alert>
            </Snackbar>
        </div>
    );
}
