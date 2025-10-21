/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useEffect, useState } from "react";
import EditUserModal from "../modal/EditUserModal";
import ConfirmDeleteDialog from "../modal/ConfirmDeleteDialog";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import IconButton from "@mui/material/IconButton";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import AddCircleIcon from "@mui/icons-material/AddCircle";
import { DataGrid } from "@mui/x-data-grid";
import VisibilityIcon from "@mui/icons-material/Visibility";
import AssignBadgeModal from "../modal/AssignBadgeModal";
import Image from "next/image";
import PlayerProgressModal from "../modal/PlayerProgressModal";
import SearchUserInput from "./SearchUserInput";
import { saveAs } from "file-saver";
import { parse } from "json2csv";

export default function UserManagementPage() {
    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [deleteUser, setDeleteUser] = useState(null);
    const [assignTarget, setAssignTarget] = useState(null);
    const [loading, setLoading] = useState(false);
    const [selectedProgressUser, setSelectedProgressUser] = useState(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [snackbar, setSnackbar] = useState({
        open: false,
        message: "",
        severity: "success",
    });

    const fetchUsers = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem('accessToken');
            if (!token) throw new Error("Unauthorized: No token found");

            const res = await fetch("/api/users", {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            const data = await res.json();

            const usersWithBadges = await Promise.all(
                data.map(async (user) => {
                    const badgeRes = await fetch(`/api/users/${user.id}/badges`, {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    });
                    const badges = await badgeRes.json();
                    return { ...user, badges };
                })
            );

            if (Array.isArray(usersWithBadges)) setUsers(usersWithBadges);
        } catch (err) {
            console.error("Failed to fetch users", err);
            showSnackbar("Failed to load users", "error");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    const confirmDelete = async () => {
        const res = await fetch(`/api/users/${deleteUser.id}`, {
            method: "DELETE",
        });

        if (res.ok) {
            setUsers((prev) => prev.filter((u) => u.id !== deleteUser.id));
            showSnackbar("User deleted", "success");
        } else {
            let err = {};
            try {
                const contentType = res.headers.get("content-type");
                if (contentType && contentType.includes("application/json")) {
                    err = await res.json();
                }
            } catch (e) {
                console.warn("Response JSON parse failed:", e);
            }
            showSnackbar("Failed to delete user: " + (err.error || "Unknown error"), "error");
        }

        setDeleteUser(null);
    };

    const showSnackbar = (message, severity) => {
        setSnackbar({ open: true, message, severity });
    };

    const columns = [
        { field: "name", headerName: "Name", flex: 1 },
        { field: "email", headerName: "Email", flex: 1.5 },
        {
            field: "gender",
            headerName: "Gender",
            flex: 1,
            renderCell: (params) =>
                params.value === "none"
                    ? "Non-Binary"
                    : params.value,
        },
        {
            field: "is_sso",
            headerName: "SSO",
            flex: 0.5,
            renderCell: (params) =>
                params.row.is_sso
                    ? <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded">SSO</span>
                    : <span className="bg-gray-200 text-gray-600 text-xs px-2 py-1 rounded">Local</span>,
        },
        { field: "role", headerName: "Role", flex: 1 },
        { field: "username", headerName: "Username", flex: 1 },
        { field: "location", headerName: "Location", flex: 1 },
        { field: "division", headerName: "Division", flex: 1 },
        { field: "witel", headerName: "Witel", flex: 1 },
        {
            field: "badges",
            headerName: "Badges",
            flex: 2,
            renderCell: (params) => (
                <div className="flex flex-wrap gap-1 max-w-full overflow-hidden">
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
                    <IconButton
                        size="small"
                        onClick={() => setSelectedUser(params.row)}
                        color="primary"
                    >
                        <EditIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                        size="small"
                        onClick={() => setDeleteUser(params.row)}
                        color="error"
                    >
                        <DeleteIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                        size="small"
                        onClick={() => setAssignTarget(params.row)}
                        color="success"
                    >
                        <AddCircleIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                        size="small"
                        onClick={() => setSelectedProgressUser(params.row)}
                        color="info"
                    >
                        <VisibilityIcon fontSize="small" />
                    </IconButton>
                </div>
            ),
        },
    ];

    // Fungsi untuk mengkonversi data JSON ke format CSV dan mendownloadnya
    const exportToCSV = () => {
        const csvData = users.map((user) => ({
            Name: user.name,
            Email: user.email,
            Gender: user.gender === "none" ? "Non-Binary" : user.gender,
            SSO: user.is_sso ? "SSO" : "Local",
            Role: user.role,
            Username: user.username,
            Location: user.location,
            Division: user.division,
            Witel: user.witel,
            Badges: user.badges.map((badge) => badge.label).join(", "),
        }));

        // Menggunakan json2csv untuk menghasilkan CSV dengan pemisah koma (",")
        const csv = parse(csvData, { delimiter: "," }); // Menetapkan pemisah koma

        // Membuat Blob dari data CSV
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        saveAs(blob, "users_data.csv");
    };

    return (
        <div className="p-4">
            <h2 className="text-xl md:text-2xl font-semibold mb-4">User Management</h2>
            <SearchUserInput
                value={searchTerm}
                onChange={setSearchTerm}
                options={users.map((user) =>
                    user.name || user.email || user.username
                        ? `${user.name || ""} (${user.email || user.username})`
                        : ""
                )}
            />

            <div className="flex justify-between items-center mb-4">
                <button
                    onClick={exportToCSV}
                    className="bg-blue-500 text-white px-4 py-2 rounded-lg shadow-md hover:bg-blue-600"
                >
                    Export CSV
                </button>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 overflow-x-auto">
                {loading ? (
                    <div className="flex justify-center items-center h-64">
                        <Image
                            src="/image/fireee.gif"
                            alt="Loading..."
                            width={100}
                            height={100}
                        />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <div style={{ minWidth: "1000px", height: "calc(100vh - 250px)" }}>
                            <DataGrid
                                rows={users.filter((user) => {
                                    const term = searchTerm.toLowerCase();
                                    return (
                                        user.name?.toLowerCase().includes(term) ||
                                        user.email?.toLowerCase().includes(term) ||
                                        user.username?.toLowerCase().includes(term)
                                    );
                                })}
                                columns={columns}
                                getRowId={(row) => row.id}
                                pageSize={10}
                                rowsPerPageOptions={[10, 25, 50]}
                                disableSelectionOnClick
                                sx={{
                                    fontFamily: "inherit",
                                    fontSize: 15,
                                    "& .MuiDataGrid-columnHeaders": {
                                        backgroundColor: "#f8f9fa",
                                        fontWeight: "bold",
                                        fontSize: 15,
                                        textTransform: "uppercase",
                                    },
                                    "& .MuiDataGrid-cell": {
                                        lineHeight: "1.6rem",
                                        py: 1.2,
                                    },
                                    "& .MuiDataGrid-row": {
                                        maxHeight: "none !important",
                                    },
                                    "& .MuiDataGrid-virtualScroller": {
                                        overflow: "auto !important",
                                    },
                                }}
                            />
                        </div>
                    </div>
                )}
            </div>

            {selectedUser && (
                <EditUserModal
                    user={selectedUser}
                    onClose={() => setSelectedUser(null)}
                    onUpdate={fetchUsers}
                />
            )}

            {selectedProgressUser && (
                <PlayerProgressModal
                    user={selectedProgressUser}
                    onClose={() => setSelectedProgressUser(null)}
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

            <div className="flex justify-center items-center mt-4 text-sm text-gray-500">
                <span>© 2025 <strong>smarteye.id x Marshall</strong>, All Rights Reserved</span>
            </div>
        </div>
    );
}
