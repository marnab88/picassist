import { NextResponse } from 'next/server';
import { actor, bizGuard } from '@/lib/live/bizauth';
import { cancelAppt, fmtWhen, hmToMin, reschedule, setOutcome, utcFromLocal, getAppt } from '@/lib/live/booking';
import { addEvent, loadBook, loadCrm, loadJobs, saveBook, saveCrm, saveJobs, setStage } from '@/lib/live/crm';
import { withTenantLock } from '@/lib/live/lock';
import { automationOf, onAppointmentChange } from '@/lib/live/followups';
import { notifyCustomer } from '@/lib/live/notify';
import { bfail } from '@/lib/live/appapi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const c = await bizGuard(req);
  if (c instanceof NextResponse) return c;
  const { id } = await params;
  const b = (await req.json().catch(() => ({}))) as { action?: string; date?: string; time?: string; staffId?: string; reason?: string; notify?: boolean; note?: string; version?: number };
  const who = actor(c);
  const t = c.tenant;
  const staffOnly = ['checkin', 'attended', 'no_show', 'note'];
  if (c.user.role === 'staff' && !staffOnly.includes(b.action || '')) return NextResponse.json({ error: 'Your role cannot do this' }, { status: 403 });
  try {
    const res = await withTenantLock(t.id, async () => {
      const [book, crm, jobs] = await Promise.all([loadBook(t.id, t.template), loadCrm(t.id), loadJobs(t.id)]);
      const now = Date.now();
      const cur = getAppt(book, id);
      if (c.user.role === 'staff' && c.user.staffId && cur.staffId !== c.user.staffId) throw Object.assign(new Error('This is not your appointment'), { status: 403 });
      if (b.version !== undefined && b.version !== cur.version) throw Object.assign(new Error('This appointment was changed by someone else. Refresh and try again.'), { status: 409 });
      let a = cur, msg = '';
      const lead = cur.leadId ? crm.leads[cur.leadId] : undefined;
      switch (b.action) {
        case 'reschedule': {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '') || !/^\d{2}:\d{2}$/.test(b.time || '')) throw Object.assign(new Error('Pick a day and time'), { status: 422 });
          a = reschedule(book, id, { start: utcFromLocal(b.date!, hmToMin(b.time!), book.settings.utcOffsetMinutes), staffId: b.staffId || undefined }, who, now);
          msg = `🔁 Your booking *${a.id}* has been moved to *${fmtWhen(Date.parse(a.start), book.settings.utcOffsetMinutes, now)}* with ${a.staffName}. Reply *Hi* if that doesn’t work.`;
          if (lead) addEvent(lead, who, 'rescheduled', { note: a.id });
          break;
        }
        case 'cancel':
          a = cancelAppt(book, id, who, now, { reason: b.reason });
          msg = `❌ Your booking *${a.id}* on ${fmtWhen(Date.parse(a.start), book.settings.utcOffsetMinutes, now)} has been cancelled${b.reason ? ` (${b.reason})` : ''}. Reply *Hi* to book a new time.`;
          if (lead) setStage(lead, 'qualified', who, { force: true, note: `${a.id} cancelled` });
          break;
        case 'checkin': a = setOutcome(book, id, 'checked_in', who, now); break;
        case 'attended': a = setOutcome(book, id, 'attended', who, now, b.note); if (lead) setStage(lead, 'attended', who, { force: true, note: a.id }); break;
        case 'no_show': a = setOutcome(book, id, 'no_show', who, now, b.note); if (lead) setStage(lead, 'no_show', who, { force: true, note: a.id }); break;
        case 'note': a.notes = String(b.note || '').slice(0, 300); a.history.push({ at: new Date(now).toISOString(), by: who, action: 'note', note: a.notes }); break;
        default: throw Object.assign(new Error('Unknown action'), { status: 422 });
      }
      const ct = crm.contacts[a.phone];
      if (b.action !== 'note' && (!ct || ct.consent.optIn)) onAppointmentChange(jobs, a, automationOf(t), now);
      await Promise.all([saveBook(t.id, book), saveCrm(t.id, crm), saveJobs(t.id, jobs)]);
      return { appt: a, msg, contact: ct };
    });
    let notified: { sent: boolean; reason?: string } = { sent: false, reason: 'not requested' };
    if (res.msg && b.notify !== false) notified = await notifyCustomer(t, res.contact, res.appt.phone, res.msg, `staff:${who}`);
    return NextResponse.json({ appt: res.appt, notified });
  } catch (e) { return bfail(e); }
}
