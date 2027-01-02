import { NextResponse } from 'next/server';
import { bizGuard } from '@/lib/live/bizauth';
import { findSlots, fmtTime, minToHm, localParts } from '@/lib/live/booking';
import { loadBook } from '@/lib/live/crm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Free times for one service on one day (optionally one staff member; ignoring the appointment being moved). */
export async function GET(req: Request) {
  const c = await bizGuard(req, ['admin', 'receptionist']);
  if (c instanceof NextResponse) return c;
  const u = new URL(req.url);
  const book = await loadBook(c.tenant.id, c.tenant.template);
  const date = u.searchParams.get('date') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: 'Pick a day' }, { status: 422 });
  const slots = findSlots(book, {
    serviceCode: u.searchParams.get('service') || '', staffId: u.searchParams.get('staff') || null, date, now: Date.now(), limit: 200, perDay: 200,
    ignore: { apptId: u.searchParams.get('exclude') || undefined },
  });
  const off = book.settings.utcOffsetMinutes;
  // staff bookings may include times inside the lead time (walk-ins): recompute without it
  const walkin = findSlots({ ...book, settings: { ...book.settings, leadTimeMin: 0 } }, { serviceCode: u.searchParams.get('service') || '', staffId: u.searchParams.get('staff') || null, date, now: Date.now(), limit: 200, perDay: 200, ignore: { apptId: u.searchParams.get('exclude') || undefined } });
  const all = new Map<number, (typeof slots)[number]>();
  for (const s of [...walkin, ...slots]) if (!all.has(s.start)) all.set(s.start, s);
  return NextResponse.json({ slots: [...all.values()].sort((a, b) => a.start - b.start).map((s) => ({ time: minToHm(localParts(s.start, off).min), label: fmtTime(s.start, off), staffId: s.staffId, staffName: s.staffName })) });
}
