import { NextResponse } from 'next/server';
import { bizGuard } from '@/lib/live/bizauth';
import { loadCrm, openLead } from '@/lib/live/crm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const c = await bizGuard(req, ['admin', 'receptionist']);
  if (c instanceof NextResponse) return c;
  const crm = await loadCrm(c.tenant.id);
  const list = Object.values(crm.convs).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)).slice(0, 300).map((v) => {
    const ct = crm.contacts[v.phone];
    const l = openLead(crm, v.phone) || Object.values(crm.leads).filter((x) => x.phone === v.phone).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    return { ...v, name: ct?.name || null, optedOut: Boolean(ct?.consent.optOutAt), noConsent: ct ? !ct.consent.optIn && !ct.consent.optOutAt : false, stage: l?.stage || null, leadId: l?.id || null, source: ct?.source || null };
  });
  return NextResponse.json({ conversations: list });
}
