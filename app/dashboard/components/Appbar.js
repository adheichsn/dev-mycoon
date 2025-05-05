"use client";

import {
    AppBar as MuiAppBar,
    Toolbar,
    IconButton,
    Typography,
    Box,
    Avatar,
    Link as MuiLink,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import { useSession } from "next-auth/react";

export default function AppBar({ handleDrawerToggle }) {
    const { data: session } = useSession();

    const userName = session?.user?.name ?? "User";
    const userInitial = userName?.charAt(0).toUpperCase();

    return (
        <MuiAppBar
            position="fixed"
            elevation={1}
            sx={{
                zIndex: (theme) => theme.zIndex.drawer + 1,
                backgroundColor: "#ffffff",
                color: "#1e1e1e",
            }}
        >
            <Toolbar
                sx={{
                    px: 2,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                }}
            >
                {/* Kiri: Toggle + Judul */}
                <Box sx={{ display: "flex", alignItems: "center" }}>
                    <IconButton
                        color="inherit"
                        edge="start"
                        onClick={handleDrawerToggle}
                        sx={{ mr: 2, display: { md: "none" } }}
                    >
                        <MenuIcon />
                    </IconButton>
                    <Typography variant="h6" noWrap component="div">
                        Dashboard
                    </Typography>
                </Box>

                {/* Kanan: Avatar + Nama (link ke /profile di tab baru) */}
                {session?.user && (
                    <MuiLink
                        href="/profile"
                        target="_blank"
                        underline="none"
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            color: "inherit",
                            gap: 1.5,
                        }}
                    >
                        <Avatar
                            src={session.user.image ?? undefined}
                            sx={{ bgcolor: "#1976d2", width: 32, height: 32, fontSize: 16 }}
                        >
                            {!session.user.image && userInitial}
                        </Avatar>
                        <Typography variant="body1" sx={{ fontWeight: 500 }}>
                            {userName}
                        </Typography>
                    </MuiLink>
                )}
            </Toolbar>
        </MuiAppBar>
    );
}
