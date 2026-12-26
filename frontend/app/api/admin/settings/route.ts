import { NextResponse } from 'next/server';
import { channelStatus, fail, guard } from '@/lib/live/admin';
import { changePassword, createAdmin, getAdmins, publicAdmin, removeAdmin, sessionCookie, sessionToken } from '@/lib/live/auth';
import { getPlatform, savePlatform } from '@/lib/live/tenants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function snapshot() {
  return {
    platform: await getPlatform(),
    admins: Object.values(await getAdmins()).map(publicAdmin).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)),
    status: channelStatus(),
  };
}

export async function GET(req: Request) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  return NextResponse.json(await snapshot());
}

export async function POST(req: Request) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  const b = (await req.json().catch(() => ({}))) as Record<string, string>;
  try {
    switch (b.action) {
      case 'channel':
        if (b.channel !== 'wishper' && b.channel !== 'meta') throw new Error('Unknown channel');
        await savePlatform({ defaultChannel: b.channel });
        break;
      case 'addAdmin':
        if (a.role !== 'owner') throw new Error('Only the owner can add admins');
        await createAdmin(b.username || '', b.name || '', b.password || '', 'admin');
        break;
      case 'removeAdmin':
        await removeAdmin(a, b.username || '');
        break;
      case 'password': {
        const updated = await changePassword(a.username, b.current || '', b.next || '');
        return NextResponse.json(await snapshot(), { headers: { 'Set-Cookie': sessionCookie(sessionToken(updated)) } });
      }
      default: throw new Error('Unknown action');
    }
    return NextResponse.json(await snapshot());
  } catch (e) { return fail(e); }
}
