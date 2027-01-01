import { NextResponse } from 'next/server';
import { actor, bizGuard } from '@/lib/live/bizauth';
import { createAppointment, fmtWhen, hmToMin, localParts, utcFromLocal, addDays } from '@/lib/live/booking';
import { createLead, ensureContact, ensureConv, loadBook, loadCrm, loadJobs, openLead, optIn, saveBook, saveCrm, saveJobs, setStage, type Source } from '@/lib/live/crm';
import { normalizePhone } from '@/lib/bot/engine';
import { withTenantLock } from '@/lib/live/lock';
import { automationOf, onAppointmentChange } from '@/lib/live/followups';
import { notifyCustomer } from '@/lib/live/notify';
import { bfail } from '@/lib/live/appapi';
import { getTenantData } from '@/lib/live/tenants';
import { PRESETS } from '@/lib/live/presets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const c = await bizGuard(req);
  if (c instanceof NextResponse) return c;
  const u = new URL(req.url);
  const book = await loadBook(c.tenant.id, c.tenant.template);
  const off = book.settings.utcOffsetMinutes;
  const today = localParts(Date.now(), off).date;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get('from') || '') ? u.searchParams.get('from')! : today;
  const days = Math.min(42, Math.max(1, Number(u.searchParams.get('days')) || 7));
  const a = utcFromLocal(from, 0, off), z = utcFromLocal(addDays(from, days), 0, off);
  const onlyStaff = c.user.role === 'staff' && c.user.staffId ? c.user.staffId : null;
  const appts = Object.values(book.appts).filter((x) => Date.parse(x.start) >= a && Date.parse(x.start) < z && (!onlyStaff || x.staffId === onlyStaff)).sort((x, y) => x.start.localeCompare(y.start));
  return NextResponse.json({ today, from, days, offset: off, appts, staff: book.staff, services: book.services, hours: book.hours, timeOff: book.timeOff, settings: book.settings, onlyStaff });
}

/** Staff booking: walk-in, phone call, or from the inbox. */
export async function POST(req: Request) {
  const c = await bizGuard(req, ['admin', 'receptionist']);
  if (c instanceof NextResponse) return c;
  const b = (await req.json().catch(() => ({}))) as { phone?: string; name?: string; serviceCode?: string; staffId?: string; date?: string; time?: string; source?: string; consent?: boolean; notes?: string; notify?: boolean };
  const phone = normalizePhone(b.phone || '');
  if (!phone || phone.length < 11) return NextResponse.json({ error: 'Enter the customer’s WhatsApp number' }, { status: 422 });
  if (!b.serviceCode || !b.staffId || !/^\d{4}-\d{2}-\d{2}$/.test(b.date || '') || !/^\d{2}:\d{2}$/.test(b.time || '')) return NextResponse.json({ error: 'Pick a service, staff, day and time' }, { status: 422 });
  const who = actor(c);
  const t = c.tenant;
  try {
    const { appt, contact } = await withTenantLock(t.id, async () => {
      const [book, crm, jobs] = await Promise.all([loadBook(t.id, t.template), loadCrm(t.id), loadJobs(t.id)]);
      const now = Date.now();
      const name = String(b.name || '').trim().slice(0, 80) || crm.contacts[phone]?.name || 'Customer';
      const source = (b.source || 'walk-in') as Source;
      const ct = ensureContact(crm, phone, { name, source, consent: { optIn: false, at: null, source: 'not given', optOutAt: null } });
      if (!ct.name) ct.name = name;
      if (b.consent && !ct.consent.optIn) optIn(crm, phone, who, `Agreed when booking (${source}), recorded by ${who}`);
      ensureConv(crm, phone);
      const lead = openLead(crm, phone) || createLead(crm, phone, { name, source, by: who });
      const start = utcFromLocal(b.date!, hmToMin(b.time!), book.settings.utcOffsetMinutes);
      const a = createAppointment(book, { phone, name, serviceCode: b.serviceCode!, staffId: b.staffId!, start, source, leadId: lead.id, notes: String(b.notes || '').slice(0, 300), by: who }, now);
      lead.apptIds.push(a.id); lead.interest = lead.interest || a.serviceName; lead.value = lead.value || a.price;
      setStage(lead, 'booked', who, { force: true, note: a.id });
      if (ct.consent.optIn) onAppointmentChange(jobs, a, automationOf(t), now);
      await Promise.all([saveBook(t.id, book), saveCrm(t.id, crm), saveJobs(t.id, jobs)]);
      return { appt: a, contact: ct };
    });
    let notified = { sent: false, reason: 'not requested' } as { sent: boolean; reason?: string };
    if (b.notify !== false) {
      const data = await getTenantData(t);
      const book = await loadBook(t.id, t.template);
      const word = PRESETS[t.template]?.word || 'appointment';
      notified = await notifyCustomer(t, contact, phone, `✅ Your ${word} at *${data.settings.name}* is confirmed.\nBooking ID: *${appt.id}*\n${appt.serviceName} · ${appt.staffName}\n🗓️ ${fmtWhen(Date.parse(appt.start), book.settings.utcOffsetMinutes)}${data.settings.address ? `\n📍 ${data.settings.address}` : ''}\n\nReply *Hi* to reschedule or cancel.`, `staff:${who}`);
    }
    return NextResponse.json({ appt, notified });
  } catch (e) { return bfail(e); }
}
