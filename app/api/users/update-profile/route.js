import { db } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/options';

export async function PUT(req) {
    const session = await getServerSession(authOptions);
    if (!session) return new Response('Unauthorized', { status: 401 });

    const { name, division_id, witel_id } = await req.json();

    await db.query(
        `UPDATE users SET name = ?, division_id = ?, witel_id = ? WHERE email = ?`,
        [name, division_id || null, witel_id || null, session.user.email]
    );

    return new Response('Updated', { status: 200 });
}
