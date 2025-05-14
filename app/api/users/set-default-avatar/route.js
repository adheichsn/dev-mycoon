import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { join } from 'path';
import { unlink } from 'fs/promises';
import { db } from '@/lib/db';

export async function POST(req) {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const [[user]] = await db.query('SELECT profile_picture FROM users WHERE id = ?', [token.id]);

        if (user?.profile_picture && user.profile_picture.includes(`/uploads/`)) {
            const oldPath = join(process.cwd(), 'public', user.profile_picture);
            try { await unlink(oldPath); } catch {}
        }

        const defaultUrl = '/Defaultavatar.png';
        await db.query('UPDATE users SET profile_picture = ? WHERE id = ?', [defaultUrl, token.id]);

        return NextResponse.json({ imageUrl: defaultUrl });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: 'Gagal mengatur default avatar' }, { status: 500 });
    }
}
