import { NextResponse } from 'next/server';
import { bizGuard } from '@/lib/live/bizauth';
import { loadBook, loadCrm, loadJobs, OPEN_STAGES, type LeadStage } from '@/lib/live/crm';
import { localParts } from '@/lib/live/booking';
import { tickAll } from '@/lib/live/followups';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REACHED: Record<LeadStage, number> = { new: 0, engaged: 1, qualified: 2, booking: 3, booked: 4, no_show: 4, attended: 5, lost: -1 };

export async function GET(req: Request) {
  const c = await bizGuard(req);
  if (c instanceof NextResponse) return c;
  tickAll().catch(() => {});
  const t = c.tenant;
  const [crm, book, jobs] = await Promise.all([loadCrm(t.id), loadBook(t.id, t.template), loadJobs(t.id)]);
  const now = Date.now(), off = book.settings.utcOffsetMinutes, today = localParts(now, off).date;
  const mine = (staffId: string) => c.user.role !== 'staff' || !c.user.staffId || c.user.staffId === staffId;
  const appts = Object.values(book.appts);
  const todays = appts.filter((a) => localParts(Date.parse(a.start), off).date === today && a.state !== 'cancelled' && mine(a.staffId)).sort((a, b) => a.start.localeCompare(b.start));
  const leads = Object.values(crm.leads);
  const d30 = now - 30 * 864e5, d7 = now - 7 * 864e5;
  const cohort = leads.filter((l) => Date.parse(l.createdAt) > d30);
  // funnel by the furthest stage each lead reached (from its history)
  const furthest = (l: (typeof leads)[number]) => Math.max(REACHED[l.stage], ...l.events.map((e) => (e.to ? REACHED[e.to as LeadStage] ?? 0 : 0)));
  const funnel = { new: cohort.length, qualified: cohort.filter((l) => furthest(l) >= 2).length, booked: cohort.filter((l) => furthest(l) >= 4).length, attended: cohort.filter((l) => l.stage === 'attended' || l.events.some((e) => e.to === 'attended')).length };
  const convs = Object.values(crm.convs);
  const needsReply = convs.filter((v) => v.owner === 'human' && (v.lastDir === 'in' || v.ownerUser === 'bot')).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  const due30 = appts.filter((a) => Date.parse(a.start) > d30 && Date.parse(a.start) < now && a.state !== 'cancelled');
  const attended30 = due30.filter((a) => a.state === 'attended').length, noShow30 = due30.filter((a) => a.state === 'no_show').length;
  const overdue = leads.filter((l) => OPEN_STAGES.includes(l.stage) && l.nextAction && Date.parse(l.nextAction.at) < now);
  const failed = jobs.filter((j) => j.status === 'failed' && Date.parse(j.dueAt) > d7);
  const upcoming = jobs.filter((j) => j.status === 'pending').length;
  const unmarked = appts.filter((a) => ['confirmed', 'checked_in'].includes(a.state) && Date.parse(a.end) < now - 30 * 60000 && mine(a.staffId));
  return NextResponse.json({
    today, offset: off,
    kpis: {
      newLeads7: leads.filter((l) => Date.parse(l.createdAt) > d7).length,
      booked7: appts.filter((a) => Date.parse(a.createdAt) > d7 && a.state !== 'cancelled').length + leads.filter((l) => l.orderCodes.length && Date.parse(l.createdAt) > d7).length,
      needsReply: needsReply.length,
      showRate: attended30 + noShow30 ? Math.round((attended30 / (attended30 + noShow30)) * 100) : null,
      attended30, noShow30,
    },
    todays: todays.map((a) => ({ id: a.id, start: a.start, end: a.end, name: a.name, phone: a.phone, serviceName: a.serviceName, staffName: a.staffName, state: a.state })),
    needsReply: needsReply.slice(0, 8).map((v) => ({ phone: v.phone, name: crm.contacts[v.phone]?.name || null, preview: v.lastPreview, at: v.lastMessageAt, unread: v.unread, reason: v.handoffReason })),
    funnel,
    alerts: { overdue: overdue.length, failed: failed.length, unmarked: unmarked.length, upcomingJobs: upcoming, handoffs: convs.filter((v) => v.owner === 'human').length },
    recentLeads: leads.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6).map((l) => ({ id: l.id, name: l.name || crm.contacts[l.phone]?.name || null, phone: l.phone, stage: l.stage, source: l.source, interest: l.interest, createdAt: l.createdAt })),
  });
}
