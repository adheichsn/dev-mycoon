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
    Toolbar,
    Typography,
    Box,
    Divider,
} from "@mui/material";
import GroupIcon from "@mui/icons-material/Group";
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents";
import FeedbackIcon from "@mui/icons-material/Feedback";
import AccountCircleIcon from "@mui/icons-material/AccountCircle";
import LogoutIcon from "@mui/icons-material/Logout";
import { signOut } from "next-auth/react";

const drawerWidth = 240;

const menu = [
    { label: "Users", href: "/dashboard/users", icon: <GroupIcon /> },
    { label: "Badges", href: "/dashboard/badges", icon: <EmojiEventsIcon /> },
    { label: "Feedback", href: "/dashboard/feedback", icon: <FeedbackIcon /> },
    { label: "Profile", href: "/profile", icon: <AccountCircleIcon /> },
];

export default function Sidebar() {
    const pathname = usePathname();

    return (
        <Drawer
            variant="permanent"
            sx={{
                width: drawerWidth,
                flexShrink: 0,
                [`& .MuiDrawer-paper`]: {
                    width: drawerWidth,
                    boxSizing: "border-box",
                    backgroundColor: "#1F2754",
                    color: "white",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                },
            }}
        >
            {/* TOP: Title + Menu */}
            <Box>
                <Toolbar>
                    <Typography variant="h6" noWrap>
                        Admin Panel
                    </Typography>
                </Toolbar>
                <List>
                    {menu.map((item) => (
                        <ListItem key={item.href} disablePadding>
                            <ListItemButton
                                component={Link}
                                href={item.href}
                                selected={pathname === item.href}
                                sx={{
                                    "&.Mui-selected": {
                                        backgroundColor: "#2C3B78",
                                        "&:hover": {
                                            backgroundColor: "#334080",
                                        },
                                    },
                                    "&:hover": {
                                        backgroundColor: "#2C3B78",
                                    },
                                }}
                            >
                                <ListItemIcon sx={{ color: "inherit" }}>{item.icon}</ListItemIcon>
                                <ListItemText primary={item.label} />
                            </ListItemButton>
                        </ListItem>
                    ))}
                </List>
            </Box>

            <Box>
                <Divider sx={{ borderColor: "#3C4A93" }} />
                <List>
                    <ListItem disablePadding>
                        <ListItemButton onClick={() => signOut({ callbackUrl: "/" })}>
                            <ListItemIcon sx={{ color: "inherit" }}>
                                <LogoutIcon />
                            </ListItemIcon>
                            <ListItemText primary="Logout" />
                        </ListItemButton>
                    </ListItem>
                </List>
            </Box>
        </Drawer>
    );
}
