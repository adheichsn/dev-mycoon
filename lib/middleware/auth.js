import { authOptions } from "../auth";
import { getServerSession } from "next-auth/next";
import { NextResponse } from "next/server";

/**
 * Hanya mengizinkan user dengan role 'admin'
 * @param {Request} req - HTTP request dari Next.js App Router
 * @returns {Session|null}
 */
export async function requireAdmin(req) {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "admin") {
        return null;
    }

    return session;
}

/**
 * Mengizinkan semua user yang sudah login
 * @param {Request} req - HTTP request dari Next.js App Router
 * @returns {Session|null}
 */
export async function requireAuth(req) {
    const session = await getServerSession(authOptions);

    if (!session) {
        return null;
    }

    return session;
}
