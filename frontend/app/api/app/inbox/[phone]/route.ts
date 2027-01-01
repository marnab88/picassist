import { NextResponse } from 'next/server';
import { actor, bizGuard } from '@/lib/live/bizauth';
import { addEvent, loadBook, loadCrm, messages, openLead, optIn, resumeBot, saveCrm, takeOver, ensureConv, leadFor } from '@/lib/live/crm';
import { withTenantLock } from '@/lib/live/lock';
import { staffReply } from '@/lib/live/runtime';
import { bfail } from '@/lib/live/appapi';
import { effectiveChannel, getPlatform } from '@/lib/live/tenants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ phone: string }> };

async function thread(tid: string, template: string, phone: string) {
  const [crm, book, msgs] = await Promise.all([loadCrm(tid), loadBook(tid, template), messages(tid, phone, 200)]);
  const ct = crm.contacts[phone];
  if (!ct && !crm.convs[phone]) return null;
  const leads = Object.values(crm.leads).filter((l) => l.phone === phone).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const { flow: _f, ...contact } = ct || ({} as NonNullable<typeof ct>);
  return {
    contact, conv: crm.convs[phone] || null, lead: openLead(crm, phone) || leads[0] || null, leads,
    appts: Object.values(book.appts).filter((a) => a.phone === phone).sort((a, b) => b.start.localeCompare(a.start)),
    messages: msgs,
  };
}

export async function GET(req: Request, { params }: Ctx) {
  const c = await bizGuard(req, ['admin', 'receptionist']);
  if (c instanceof NextResponse) return c;
  const phone = decodeURIComponent((await params).phone).replace(/\D/g, '');
  // opening a chat marks it read
  await withTenantLock(c.tenant.id, async () => { const crm = await loadCrm(c.tenant.id); if (crm.convs[phone]?.unread) { crm.convs[phone].unread = 0; await saveCrm(c.tenant.id, crm); } }).catch(() => {});
  const p = await getPlatform();
  const out = await thread(c.tenant.id, c.tenant.template, phone);
  if (!out) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  const lastIn = out.contact.lastInboundAt ? Date.parse(out.contact.lastInboundAt) : 0;
  return NextResponse.json({ ...out, channel: effectiveChannel(c.tenant, p), windowOpen: Date.now() - lastIn < 24 * 3600000 });
}

export async function POST(req: Request, { params }: Ctx) {
  const c = await bizGuard(req, ['admin', 'receptionist']);
  if (c instanceof NextResponse) return c;
  const phone = decodeURIComponent((await params).phone).replace(/\D/g, '');
  const b = (await req.json().catch(() => ({}))) as { action?: string; text?: string; version?: number; note?: string; template?: boolean };
  const who = actor(c);
  try {
    if (b.action === 'reply') {
      const r = await staffReply(c.tenant, phone, b.text || '', who, { template: b.template });
      if (r.status === 'failed') return NextResponse.json({ error: `Not delivered: ${r.error}` }, { status: 502 });
    } else {
      await withTenantLock(c.tenant.id, async () => {
        const crm = await loadCrm(c.tenant.id);
        if (b.action === 'takeover') takeOver(crm, phone, who, 'Taken over by staff', b.version);
        else if (b.action === 'resume') resumeBot(crm, phone, who, b.version);
        else if (b.action === 'note') { const l = leadFor(crm, phone, who); addEvent(l, who, 'note', { note: String(b.note || '').slice(0, 500) }); ensureConv(crm, phone); }
        else if (b.action === 'optin') optIn(crm, phone, who, String(b.note || 'Customer agreed (recorded by staff)').slice(0, 120));
        else throw new Error('Unknown action');
        await saveCrm(c.tenant.id, crm);
      });
    }
    const p = await getPlatform();
    const out = await thread(c.tenant.id, c.tenant.template, phone);
    const lastIn = out?.contact.lastInboundAt ? Date.parse(out.contact.lastInboundAt) : 0;
    return NextResponse.json({ ...out, channel: effectiveChannel(c.tenant, p), windowOpen: Date.now() - lastIn < 24 * 3600000 });
  } catch (e) { return bfail(e); }
}
