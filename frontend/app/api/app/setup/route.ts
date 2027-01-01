import { NextResponse } from 'next/server';
import { bizGuard } from '@/lib/live/bizauth';
import { cleanSetup } from '@/lib/live/booking';
import { loadBook, saveBook } from '@/lib/live/crm';
import { withTenantLock } from '@/lib/live/lock';
import { bfail } from '@/lib/live/appapi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const c = await bizGuard(req, ['admin']);
  if (c instanceof NextResponse) return c;
  const b = await loadBook(c.tenant.id, c.tenant.template);
  return NextResponse.json({ services: b.services, staff: b.staff, hours: b.hours, timeOff: b.timeOff, settings: b.settings });
}

export async function PUT(req: Request) {
  const c = await bizGuard(req, ['admin']);
  if (c instanceof NextResponse) return c;
  const input = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const b = await withTenantLock(c.tenant.id, async () => {
      const cur = await loadBook(c.tenant.id, c.tenant.template);
      const next = cleanSetup(input, cur);
      await saveBook(c.tenant.id, next);
      return next;
    });
    return NextResponse.json({ services: b.services, staff: b.staff, hours: b.hours, timeOff: b.timeOff, settings: b.settings });
  } catch (e) { return bfail(e); }
}
