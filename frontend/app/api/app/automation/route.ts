import { NextResponse } from 'next/server';
import { bizGuard } from '@/lib/live/bizauth';
import { loadCrm, loadJobs } from '@/lib/live/crm';
import { automationOf } from '@/lib/live/followups';
import { updateTenant } from '@/lib/live/tenants';
import { bfail } from '@/lib/live/appapi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function snapshot(tid: string, auto: ReturnType<typeof automationOf>) {
  const [jobs, crm] = await Promise.all([loadJobs(tid), loadCrm(tid)]);
  const name = (p: string) => crm.contacts[p]?.name || null;
  const pending = jobs.filter((j) => j.status === 'pending').sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 60).map((j) => ({ ...j, name: name(j.phone) }));
  const recent = jobs.filter((j) => j.status !== 'pending').sort((a, b) => b.dueAt.localeCompare(a.dueAt)).slice(0, 60).map((j) => ({ ...j, name: name(j.phone) }));
  const optedOut = Object.values(crm.contacts).filter((x) => x.consent.optOutAt).length;
  const noConsent = Object.values(crm.contacts).filter((x) => !x.consent.optIn && !x.consent.optOutAt).length;
  return { automation: auto, pending, recent, optedOut, noConsent };
}

export async function GET(req: Request) {
  const c = await bizGuard(req, ['admin', 'receptionist']);
  if (c instanceof NextResponse) return c;
  return NextResponse.json(await snapshot(c.tenant.id, automationOf(c.tenant)));
}

export async function PUT(req: Request) {
  const c = await bizGuard(req, ['admin']);
  if (c instanceof NextResponse) return c;
  try {
    const t = await updateTenant(c.tenant.id, { automation: (await req.json().catch(() => ({}))) as Record<string, unknown> });
    return NextResponse.json(await snapshot(t.id, automationOf(t)));
  } catch (e) { return bfail(e); }
}
