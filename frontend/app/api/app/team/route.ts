import { NextResponse } from 'next/server';
import { bizGuard, createBizUser, deleteBizUser, tenantUsers, updateBizUser, type BizRole } from '@/lib/live/bizauth';
import { loadBook } from '@/lib/live/crm';
import { bfail } from '@/lib/live/appapi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function snapshot(tid: string, template: string) {
  const book = await loadBook(tid, template);
  return { users: await tenantUsers(tid), staff: book.staff.map((s) => ({ id: s.id, name: s.name })) };
}

export async function GET(req: Request) {
  const c = await bizGuard(req, ['admin']);
  if (c instanceof NextResponse) return c;
  return NextResponse.json(await snapshot(c.tenant.id, c.tenant.template));
}

export async function POST(req: Request) {
  const c = await bizGuard(req, ['admin']);
  if (c instanceof NextResponse) return c;
  const b = (await req.json().catch(() => ({}))) as { action?: string; username?: string; name?: string; password?: string; role?: BizRole; staffId?: string | null; active?: boolean; phone?: string };
  try {
    if (b.action === 'create') await createBizUser(c.tenant.id, { username: b.username || '', name: b.name || '', password: b.password || '', role: b.role || 'receptionist', staffId: b.staffId, phone: b.phone });
    else if (b.action === 'update') {
      if (b.username === c.user.username && (b.active === false || (b.role && b.role !== 'admin'))) throw new Error('You cannot remove your own admin access');
      await updateBizUser(c.tenant.id, b.username || '', { name: b.name, role: b.role, staffId: b.staffId, active: b.active, password: b.password || undefined, phone: b.phone });
    } else if (b.action === 'delete') {
      if (b.username === c.user.username) throw new Error('You cannot delete yourself');
      await deleteBizUser(c.tenant.id, b.username || '');
    } else throw new Error('Unknown action');
    return NextResponse.json(await snapshot(c.tenant.id, c.tenant.template));
  } catch (e) { return bfail(e); }
}
