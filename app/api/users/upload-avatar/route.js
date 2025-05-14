import { writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { db } from '@/lib/db';

export const config = {
    api: { bodyParser: false },
};

export async function POST(req) {
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get('file');

    if (!file) return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });

    const mime = file.type;
    if (!['image/jpeg', 'image/png'].includes(mime)) {
        return NextResponse.json({ error: 'Hanya file JPG/PNG yang diperbolehkan' }, { status: 400 });
    }

    if (file.size > 2 * 1024 * 1024) {
        return NextResponse.json({ error: 'Ukuran maksimal 2MB' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = mime === 'image/png' ? 'png' : 'jpg';
    const filename = `avatar-${token.id}.${ext}`;
    const filepath = join(process.cwd(), 'public', 'uploads', filename);

    try {
        const [[user]] = await db.query('SELECT profile_picture FROM users WHERE id = ?', [token.id]);
        if (user?.profile_picture && user.profile_picture.includes(`/uploads/`)) {
            const oldPath = join(process.cwd(), 'public', user.profile_picture);
            try { await unlink(oldPath); } catch { }
        }

        await writeFile(filepath, buffer);

        const url = `/uploads/${filename}`;
        await db.query('UPDATE users SET profile_picture = ? WHERE id = ?', [url, token.id]);

        return NextResponse.json({ imageUrl: url });
    } catch (err) {
        console.error('Upload error:', err);
        return NextResponse.json({ error: 'Upload gagal' }, { status: 500 });
    }
}
