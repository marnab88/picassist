import { NextResponse } from 'next/server';
import { actor, bizGuard, tenantUsers } from '@/lib/live/bizauth';
import { addEvent, createLead, ensureContact, ensureConv, loadCrm, openLead, optIn, saveCrm, type Source } from '@/lib/live/crm';
import { normalizePhone } from '@/lib/bot/engine';
import { withTenantLock } from '@/lib/live/lock';
import { bfail } from '@/lib/live/appapi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SOURCES: Source[] = ['whatsapp', 'ad', 'qr', 'website', 'walk-in', 'phone', 'referral', 'manual', 'unknown'];

export async function GET(req: Request) {
  const c = await bizGuard(req, ['admin', 'receptionist']);
  if (c instanceof NextResponse) return c;
  const [crm, users] = await Promise.all([loadCrm(c.tenant.id), tenantUsers(c.tenant.id)]);
  const leads = Object.values(crm.leads).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 1000).map((l) => {
    const ct = crm.contacts[l.phone];
    return { ...l, events: l.events.slice(-30), contactName: ct?.name || null, optedOut: Boolean(ct?.consent.optOutAt), noConsent: ct ? !ct.consent.optIn && !ct.consent.optOutAt : false, consent: ct?.consent || null, convOwner: crm.convs[l.phone]?.owner || 'bot' };
  });
  return NextResponse.json({ leads, users: users.filter((u) => u.active).map((u) => ({ username: u.username, name: u.name })) });
}

/** Manual lead: walk-in, phone call, referral. WhatsApp follow-ups only if the customer agreed (consent). */
export async function POST(req: Request) {
  const c = await bizGuard(req, ['admin', 'receptionist']);
  if (c instanceof NextResponse) return c;
  const b = (await req.json().catch(() => ({}))) as { name?: string; phone?: string; source?: string; interest?: string; consent?: boolean; note?: string };
  const phone = normalizePhone(b.phone || '');
  if (!phone || phone.length < 11) return NextResponse.json({ error: 'Enter a valid WhatsApp number' }, { status: 422 });
  const source = (SOURCES.includes(b.source as Source) ? b.source : 'manual') as Source;
  const who = actor(c);
  try {
    const lead = await withTenantLock(c.tenant.id, async () => {
      const crm = await loadCrm(c.tenant.id);
      const name = String(b.name || '').trim().slice(0, 80);
      ensureContact(crm, phone, { name, source, consent: { optIn: false, at: null, source: 'not given', optOutAt: null } });
      if (b.consent) optIn(crm, phone, who, `Agreed in person (${source}), recorded by ${who}`);
      ensureConv(crm, phone);
      const l = openLead(crm, phone) || createLead(crm, phone, { name, source, interest: String(b.interest || '').slice(0, 120), by: who });
      if (b.note) addEvent(l, who, 'note', { note: String(b.note).slice(0, 500) });
      await saveCrm(c.tenant.id, crm);
      return l;
    });
    return NextResponse.json({ lead });
  } catch (e) { return bfail(e); }
}
