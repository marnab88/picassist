import { NextResponse } from 'next/server';
import { fail, guard, tenantRow, tenantStats } from '@/lib/live/admin';
import { createTenant, getTenantData, listTenants } from '@/lib/live/tenants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  const tenants = await listTenants();
  const rows = await Promise.all(tenants.map(async (t) => tenantRow(t, tenantStats(await getTenantData(t)))));
  return NextResponse.json({ tenants: rows });
}

export async function POST(req: Request) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  try {
    const t = await createTenant((await req.json().catch(() => ({}))) as Record<string, unknown>);
    return NextResponse.json({ tenant: t });
  } catch (e) { return fail(e); }
}
