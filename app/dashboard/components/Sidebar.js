"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    Drawer,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Divider,
    Box,
    Typography,
    useMediaQuery,
    useTheme,
} from "@mui/material";
import DashboardIcon from '@mui/icons-material/Dashboard';
import GroupIcon from "@mui/icons-material/Group";
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents";
import FeedbackIcon from "@mui/icons-material/Feedback";
import LeaderboardIcon from "@mui/icons-material/Leaderboard";
import AccountCircleIcon from "@mui/icons-material/AccountCircle";
import LogoutIcon from "@mui/icons-material/Logout";
import ScoreboardIcon from "@mui/icons-material/Scoreboard";
import { signOut } from "next-auth/react";

const drawerWidth = 240;

const menu = [
    { label: "Dashboard", href: "/dashboard", icon: <DashboardIcon /> },
    { label: "Users", href: "/dashboard/users", icon: <GroupIcon /> },
    { label: "Badges", href: "/dashboard/badges", icon: <EmojiEventsIcon /> },
    { label: "Feedback", href: "/dashboard/feedback", icon: <FeedbackIcon /> },
    { label: "Leaderboard", href: "/dashboard/leaderboard", icon: <LeaderboardIcon /> },
    { label: "Scores", href: "/dashboard/scores", icon: <ScoreboardIcon /> },
    { label: "Profile", href: "/profile", icon: <AccountCircleIcon /> },
];

export default function Sidebar({ mobileOpen, handleDrawerToggle }) {
    const pathname = usePathname();
    const theme = useTheme();
    const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

    const drawerContent = (
        <Box className="h-full flex flex-col justify-between py-2 bg-white text-black">
            {/* Logo */}
            <Box>
                <Box className="px-4 mb-4">
                    <Typography variant="h6" className="font-bold tracking-tight">
                        <span className="text-gray-700">Telkom</span>{" "}
                        <span className="text-blue-500">Inno</span>
                        <span className="text-gray-700">Cent</span>
                    </Typography>
                </Box>

                {/* Navigation Menu */}
                <List>
                    {menu.map((item) => {
                        const isActive = pathname === item.href;
                        return (
                            <ListItem key={item.href} disablePadding sx={{ px: 1.5, py: 1 }}>
                                <ListItemButton
                                    component={Link}
                                    href={item.href}
                                    selected={isActive}
                                    sx={{
                                        borderRadius: "10px",
                                        backgroundColor: isActive ? "#E0ECFF" : "transparent",
                                        color: isActive ? "#1976d2" : "#333",
                                        "&:hover": {
                                            backgroundColor: "#E0ECFF",
                                            color: "#1976d2",
                                        },
                                    }}
                                >
                                    <ListItemIcon
                                        sx={{
                                            color: isActive ? "#1976d2" : "#666",
                                        }}
                                    >
                                        {item.icon}
                                    </ListItemIcon>
                                    <ListItemText primary={item.label} />
                                </ListItemButton>
                            </ListItem>
                        );
                    })}
                </List>
            </Box>

            {/* Logout Section */}
            <Box>
                <Divider />
                <List>
                    <ListItem disablePadding>
                        <ListItemButton
                            onClick={() => signOut({ callbackUrl: "/" })}
                            sx={{
                                borderRadius: "10px",
                                color: "#333",
                                mx: 1.5,
                                mt: 1,
                                "&:hover": {
                                    backgroundColor: "#ffebee",
                                    color: "#d32f2f",
                                },
                            }}
                        >
                            <ListItemIcon sx={{ color: "inherit" }}>
                                <LogoutIcon />
                            </ListItemIcon>
                            <ListItemText primary="Logout" />
                        </ListItemButton>
                    </ListItem>
                </List>
            </Box>
        </Box>
    );

    return (
        <>
            {/* Mobile Drawer */}
            {!isDesktop && (
                <Drawer
                    variant="temporary"
                    open={mobileOpen}
                    onClose={handleDrawerToggle}
                    ModalProps={{ keepMounted: true }}
                    sx={{
                        "& .MuiDrawer-paper": {
                            width: drawerWidth,
                            backgroundColor: "#fff",
                            color: "black",
                            borderRight: "1px solid #e0e0e0",
                        },
                    }}
                >
                    {drawerContent}
                </Drawer>
            )}

            {/* Desktop Permanent Drawer */}
            {isDesktop && (
                <Drawer
                    variant="permanent"
                    sx={{
                        width: drawerWidth,
                        flexShrink: 0,
                        "& .MuiDrawer-paper": {
                            width: drawerWidth,
                            boxSizing: "border-box",
                            backgroundColor: "#fff",
                            color: "black",
                            borderRight: "1px solid #e0e0e0",
                        },
                    }}
                    open
                >
                    {drawerContent}
                </Drawer>
            )}
        </>
    );
}
