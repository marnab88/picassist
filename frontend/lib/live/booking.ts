/**
 * Booking engine: the one place that decides which appointment times exist. Services have a duration and a buffer,
 * staff have working hours, the business has opening hours, holidays and time off. A time is offered only if the
 * whole service plus its buffer fits and overlaps nothing active for that staff member. Holds reserve a time for a
 * few minutes while the customer confirms. Every change runs inside the tenant lock (lock.ts), so two requests can
 * never book the same or an overlapping slot. Times are stored in UTC and shown in the tenant's time zone.
 */

export type HM = string; // "09:30"
export type WeekHours = Record<string, [HM, HM][]>; // "0" (Sunday) .. "6"

export type BService = {
  code: string; name: string; duration: number; buffer: number; price: number; priceNote?: string;
  description?: string; staffIds: string[]; active: boolean;
};
export type Staff = { id: string; name: string; phone: string; title: string; active: boolean; hours: WeekHours | null; color: string };
export type TimeOff = { id: string; staffId: string | null; date: string; from: HM | null; to: HM | null; note: string };
export type Hold = { id: string; phone: string; serviceCode: string; staffId: string; start: number; end: number; expiresAt: number; apptId?: string; excludeApptId?: string };

export type ApptState = 'confirmed' | 'checked_in' | 'attended' | 'no_show' | 'cancelled';
export type ApptEvent = { at: string; by: string; action: string; note?: string };
export type Appt = {
  id: string; phone: string; name: string; serviceCode: string; serviceName: string; staffId: string; staffName: string;
  start: string; end: string; state: ApptState; source: string; leadId: string | null; price: number; notes: string;
  holdId: string | null; version: number; createdAt: string; updatedAt: string; history: ApptEvent[];
};
export type BookSettings = {
  utcOffsetMinutes: number; slotStepMin: number; holdMinutes: number; leadTimeMin: number; horizonDays: number;
  cancelCutoffHours: number; maxOffer: number;
};
export type BookData = {
  services: BService[]; staff: Staff[]; hours: WeekHours; timeOff: TimeOff[]; holds: Hold[];
  appts: Record<string, Appt>; seq: number; settings: BookSettings;
};

export const ACTIVE: ApptState[] = ['confirmed', 'checked_in'];
export const DEFAULT_SETTINGS: BookSettings = { utcOffsetMinutes: 330, slotStepMin: 15, holdMinutes: 5, leadTimeMin: 60, horizonDays: 14, cancelCutoffHours: 2, maxOffer: 6 };
const MIN = 60000;
const DAY = 86400000;

export class BookingError extends Error {
  constructor(message: string, public code: 'not_found' | 'conflict' | 'invalid' | 'expired' | 'cutoff' = 'invalid') { super(message); }
}

/* ---------------- time helpers (tenant local time) ---------------- */

export const hmToMin = (hm: HM) => { const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0); };
export const minToHm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function localParts(ms: number, off: number) {
  const d = new Date(ms + off * MIN);
  return { date: d.toISOString().slice(0, 10), dow: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
export function utcFromLocal(date: string, minutes: number, off: number) {
  return Date.parse(`${date}T00:00:00Z`) + minutes * MIN - off * MIN;
}
export function addDays(date: string, n: number) { return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10); }
export function dowOf(date: string) { return new Date(`${date}T00:00:00Z`).getUTCDay(); }

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtTime(ms: number, off: number) {
  const { min } = localParts(ms, off);
  const h = Math.floor(min / 60), m = min % 60, ap = h >= 12 ? 'pm' : 'am', h12 = ((h + 11) % 12) + 1;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${ap}` : `${h12} ${ap}`;
}
export function fmtDay(date: string, todayDate?: string) {
  if (todayDate && date === todayDate) return 'Today';
  if (todayDate && date === addDays(todayDate, 1)) return 'Tomorrow';
  const d = new Date(`${date}T00:00:00Z`);
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}
export function fmtWhen(ms: number, off: number, nowMs = Date.now()) {
  return `${fmtDay(localParts(ms, off).date, localParts(nowMs, off).date)}, ${fmtTime(ms, off)}`;
}

/* ---------------- availability ---------------- */

type Interval = [number, number];
const overlaps = (a: Interval, b: Interval) => a[0] < b[1] && b[0] < a[1];

function windowsFor(d: BookData, staff: Staff, date: string): Interval[] {
  const dow = String(dowOf(date));
  const biz = d.hours[dow] || [];
  const own = staff.hours ? staff.hours[dow] || [] : biz;
  const off = d.settings.utcOffsetMinutes;
  // intersect staff hours with opening hours
  const out: Interval[] = [];
  for (const [a, b] of own) for (const [c, e] of biz) {
    const s = Math.max(hmToMin(a), hmToMin(c)), t = Math.min(hmToMin(b), hmToMin(e));
    if (t > s) out.push([utcFromLocal(date, s, off), utcFromLocal(date, t, off)]);
  }
  // remove time off (whole day or part), business-wide or for this staff member
  let res = out;
  for (const to of d.timeOff) {
    if (to.date !== date || (to.staffId && to.staffId !== staff.id)) continue;
    const cut: Interval = to.from && to.to ? [utcFromLocal(date, hmToMin(to.from), off), utcFromLocal(date, hmToMin(to.to), off)] : [utcFromLocal(date, 0, off), utcFromLocal(date, 1440, off)];
    res = res.flatMap(([s, e]) => {
      if (!overlaps([s, e], cut)) return [[s, e] as Interval];
      const parts: Interval[] = [];
      if (cut[0] > s) parts.push([s, cut[0]]);
      if (cut[1] < e) parts.push([cut[1], e]);
      return parts;
    });
  }
  return res;
}

function serviceOf(d: BookData, code: string) { return d.services.find((s) => s.code === code && s.active) || null; }
function bufferOf(d: BookData, code: string) { return d.services.find((s) => s.code === code)?.buffer || 0; }

/** Intervals a staff member is busy (active appointments incl. buffer, live holds), optionally ignoring one hold/appointment. */
function busy(d: BookData, staffId: string, now: number, ignore: { holdId?: string; apptId?: string; phone?: string } = {}): Interval[] {
  const out: Interval[] = [];
  for (const a of Object.values(d.appts)) {
    if (a.staffId !== staffId || !ACTIVE.includes(a.state) || a.id === ignore.apptId) continue;
    out.push([Date.parse(a.start), Date.parse(a.end) + bufferOf(d, a.serviceCode) * MIN]);
  }
  for (const h of d.holds) {
    if (h.staffId !== staffId || h.expiresAt <= now || h.apptId || h.id === ignore.holdId || (ignore.phone && h.phone === ignore.phone)) continue;
    out.push([h.start, h.end + bufferOf(d, h.serviceCode) * MIN]);
  }
  return out;
}

export function eligibleStaff(d: BookData, serviceCode: string) {
  const svc = serviceOf(d, serviceCode);
  if (!svc) return [];
  return d.staff.filter((s) => s.active && (svc.staffIds.length === 0 || svc.staffIds.includes(s.id)));
}

export type Slot = { start: number; end: number; staffId: string; staffName: string };

/** Free, bookable times for a service. `date` limits to one local day; otherwise searches the booking horizon. */
export function findSlots(d: BookData, opts: { serviceCode: string; staffId?: string | null; date?: string; now: number; limit?: number; perDay?: number; ignore?: { holdId?: string; apptId?: string; phone?: string } }): Slot[] {
  const svc = serviceOf(d, opts.serviceCode);
  if (!svc) return [];
  const st = d.settings, off = st.utcOffsetMinutes;
  const earliest = opts.now + st.leadTimeMin * MIN;
  const today = localParts(opts.now, off).date;
  const days = opts.date ? [opts.date] : Array.from({ length: st.horizonDays }, (_, i) => addDays(today, i));
  const staffList = eligibleStaff(d, svc.code).filter((s) => !opts.staffId || s.id === opts.staffId);
  const limit = opts.limit ?? st.maxOffer, perDay = opts.perDay ?? (opts.date ? limit : 3);
  const out: Slot[] = [];
  for (const date of days) {
    if (date < today || date > addDays(today, st.horizonDays)) continue;
    const byStart = new Map<number, Slot>();
    for (const s of staffList) {
      const b = busy(d, s.id, opts.now, opts.ignore);
      for (const [ws, we] of windowsFor(d, s, date)) {
        const step = st.slotStepMin * MIN;
        for (let t = Math.ceil(ws / step) * step; t + svc.duration * MIN <= we; t += step) {
          if (t < earliest || byStart.has(t)) continue;
          const occ: Interval = [t, t + (svc.duration + svc.buffer) * MIN];
          const fits = t + svc.duration * MIN <= we;
          if (fits && !b.some((x) => overlaps(x, occ))) byStart.set(t, { start: t, end: t + svc.duration * MIN, staffId: s.id, staffName: s.name });
        }
      }
    }
    const daySlots = [...byStart.values()].sort((a, z) => a.start - z.start);
    // spread choices across the day: morning, afternoon, evening
    const pick = daySlots.length <= perDay ? daySlots : Array.from({ length: perDay }, (_, i) => daySlots[Math.floor((i * (daySlots.length - 1)) / Math.max(1, perDay - 1))]);
    out.push(...pick);
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

/** Days (local dates) in the horizon that still have at least one free time for this service. */
export function openDays(d: BookData, serviceCode: string, now: number, staffId?: string | null, max = 7) {
  const today = localParts(now, d.settings.utcOffsetMinutes).date;
  const out: string[] = [];
  for (let i = 0; i <= d.settings.horizonDays && out.length < max; i++) {
    const date = addDays(today, i);
    if (findSlots(d, { serviceCode, staffId, date, now, limit: 1 }).length) out.push(date);
  }
  return out;
}

/* ---------------- mutations (call inside the tenant lock, then save) ---------------- */

const rid = () => Math.random().toString(36).slice(2, 10);
const iso = (ms: number) => new Date(ms).toISOString();

export function cleanupHolds(d: BookData, now: number) {
  d.holds = d.holds.filter((h) => h.expiresAt > now && !(h.apptId && h.expiresAt < now - DAY));
}

function assertFree(d: BookData, staffId: string, serviceCode: string, start: number, now: number, ignore: { holdId?: string; apptId?: string }) {
  const svc = serviceOf(d, serviceCode);
  if (!svc) throw new BookingError('That service is not available', 'invalid');
  const staff = d.staff.find((s) => s.id === staffId && s.active);
  if (!staff) throw new BookingError('That staff member is not available', 'invalid');
  if (svc.staffIds.length && !svc.staffIds.includes(staffId)) throw new BookingError(`${staff.name} does not offer ${svc.name}`, 'invalid');
  const end = start + svc.duration * MIN;
  const date = localParts(start, d.settings.utcOffsetMinutes).date;
  if (!windowsFor(d, staff, date).some(([ws, we]) => start >= ws && end <= we)) throw new BookingError(`${staff.name} is not working at that time`, 'conflict');
  const occ: Interval = [start, end + svc.buffer * MIN];
  if (busy(d, staffId, now, ignore).some((x) => overlaps(x, occ))) throw new BookingError('That time was just taken. Please choose another.', 'conflict');
  return { svc, staff, end };
}

/** Reserves a slot for a few minutes. One live hold per phone: a new hold replaces the old one. */
export function placeHold(d: BookData, phone: string, slot: { serviceCode: string; staffId: string; start: number }, now: number, excludeApptId?: string): Hold {
  cleanupHolds(d, now);
  d.holds = d.holds.filter((h) => h.phone !== phone || h.apptId);
  const { end } = assertFree(d, slot.staffId, slot.serviceCode, slot.start, now, { apptId: excludeApptId });
  const h: Hold = { id: `h_${rid()}`, phone, serviceCode: slot.serviceCode, staffId: slot.staffId, start: slot.start, end, expiresAt: now + d.settings.holdMinutes * MIN, excludeApptId };
  d.holds.push(h);
  return h;
}

export function releaseHolds(d: BookData, phone: string) { d.holds = d.holds.filter((h) => h.phone !== phone || h.apptId); }

function nextId(d: BookData) { d.seq = (d.seq || 1040) + 1; return `BK-${d.seq}`; }

/** Turns a hold into a confirmed appointment. Confirming the same hold again returns the same appointment. */
export function confirmHold(d: BookData, holdId: string, info: { phone: string; name: string; source: string; leadId: string | null; by: string }, now: number): Appt {
  const done = Object.values(d.appts).find((a) => a.holdId === holdId);
  if (done) return done;
  const h = d.holds.find((x) => x.id === holdId);
  if (!h || h.phone !== info.phone) throw new BookingError('That time is no longer held. Please pick a time again.', 'expired');
  if (h.expiresAt <= now) throw new BookingError('Your hold on that time expired. Please pick a time again.', 'expired');
  if (h.excludeApptId) return reschedule(d, h.excludeApptId, { staffId: h.staffId, start: h.start, holdId: h.id }, info.by, now);
  const { svc, staff, end } = assertFree(d, h.staffId, h.serviceCode, h.start, now, { holdId: h.id });
  const id = nextId(d);
  const a: Appt = {
    id, phone: info.phone, name: info.name, serviceCode: svc.code, serviceName: svc.name, staffId: staff.id, staffName: staff.name,
    start: iso(h.start), end: iso(end), state: 'confirmed', source: info.source, leadId: info.leadId, price: svc.price, notes: '',
    holdId: h.id, version: 1, createdAt: iso(now), updatedAt: iso(now), history: [{ at: iso(now), by: info.by, action: 'booked' }],
  };
  d.appts[id] = a;
  h.apptId = id;
  return a;
}

/** Staff booking (walk-in, phone call): checks the slot directly without a hold. */
export function createAppointment(d: BookData, input: { phone: string; name: string; serviceCode: string; staffId: string; start: number; source: string; leadId: string | null; notes?: string; by: string }, now: number): Appt {
  const { svc, staff, end } = assertFree(d, input.staffId, input.serviceCode, input.start, now, {});
  const id = nextId(d);
  const a: Appt = {
    id, phone: input.phone, name: input.name, serviceCode: svc.code, serviceName: svc.name, staffId: staff.id, staffName: staff.name,
    start: iso(input.start), end: iso(end), state: 'confirmed', source: input.source, leadId: input.leadId, price: svc.price, notes: input.notes || '',
    holdId: null, version: 1, createdAt: iso(now), updatedAt: iso(now), history: [{ at: iso(now), by: input.by, action: 'booked', note: input.source }],
  };
  d.appts[id] = a;
  return a;
}

export function getAppt(d: BookData, id: string) {
  const a = d.appts[id];
  if (!a) throw new BookingError('Appointment not found', 'not_found');
  return a;
}

/** Moves an appointment to a new time (and optionally staff) in one step; the old time is freed only if the new one fits. */
export function reschedule(d: BookData, id: string, to: { staffId?: string; start: number; holdId?: string }, by: string, now: number): Appt {
  const a = getAppt(d, id);
  if (a.state !== 'confirmed') throw new BookingError(`A ${a.state.replace('_', '-')} appointment cannot be moved`, 'invalid');
  const staffId = to.staffId || a.staffId;
  const { staff, end } = assertFree(d, staffId, a.serviceCode, to.start, now, { apptId: a.id, holdId: to.holdId });
  const from = a.start;
  a.start = iso(to.start); a.end = iso(end); a.staffId = staff.id; a.staffName = staff.name;
  a.version += 1; a.updatedAt = iso(now);
  a.history.push({ at: iso(now), by, action: 'rescheduled', note: `from ${from}` });
  if (to.holdId) { const h = d.holds.find((x) => x.id === to.holdId); if (h) h.apptId = a.id; }
  return a;
}

export function cancelAppt(d: BookData, id: string, by: string, now: number, opts: { enforceCutoff?: boolean; reason?: string } = {}): Appt {
  const a = getAppt(d, id);
  if (a.state === 'cancelled') return a;
  if (a.state !== 'confirmed') throw new BookingError(`A ${a.state.replace('_', '-')} appointment cannot be cancelled`, 'invalid');
  if (opts.enforceCutoff && Date.parse(a.start) - now < d.settings.cancelCutoffHours * 3600000) {
    throw new BookingError(`Appointments can be cancelled up to ${d.settings.cancelCutoffHours} hours before. Please talk to our team.`, 'cutoff');
  }
  a.state = 'cancelled'; a.version += 1; a.updatedAt = iso(now);
  a.history.push({ at: iso(now), by, action: 'cancelled', note: opts.reason });
  return a;
}

export function setOutcome(d: BookData, id: string, state: 'checked_in' | 'attended' | 'no_show', by: string, now: number, note?: string): Appt {
  const a = getAppt(d, id);
  const allowed: Record<string, ApptState[]> = { checked_in: ['confirmed'], attended: ['confirmed', 'checked_in', 'no_show'], no_show: ['confirmed', 'checked_in', 'attended'] };
  if (!allowed[state].includes(a.state)) throw new BookingError(`Cannot mark a ${a.state.replace('_', '-')} appointment as ${state.replace('_', '-')}`, 'invalid');
  if (state !== 'checked_in' && Date.parse(a.start) > now + 30 * MIN) throw new BookingError('This appointment has not started yet', 'invalid');
  const was = a.state;
  a.state = state; a.version += 1; a.updatedAt = iso(now);
  a.history.push({ at: iso(now), by, action: state, note: ['attended', 'no_show'].includes(was) ? `corrected from ${was}${note ? `: ${note}` : ''}` : note });
  return a;
}

export function upcomingFor(d: BookData, phone: string, now: number) {
  return Object.values(d.appts).filter((a) => a.phone === phone && a.state === 'confirmed' && Date.parse(a.end) > now).sort((a, z) => a.start.localeCompare(z.start));
}

/* ---------------- setup validation ---------------- */

const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export function cleanHours(h: unknown): WeekHours {
  const out: WeekHours = {};
  for (let i = 0; i < 7; i++) {
    const day = (h as Record<string, unknown>)?.[String(i)];
    out[String(i)] = Array.isArray(day)
      ? (day as unknown[]).filter((r): r is [string, string] => Array.isArray(r) && HM_RE.test(String(r[0])) && HM_RE.test(String(r[1])) && hmToMin(String(r[1])) > hmToMin(String(r[0]))).slice(0, 4).map((r) => [r[0], r[1]])
      : [];
  }
  return out;
}

export function cleanSetup(input: Record<string, unknown>, cur: BookData): BookData {
  const d: BookData = { ...cur };
  if (Array.isArray(input.staff)) {
    d.staff = (input.staff as Record<string, unknown>[]).slice(0, 50).map((s, i) => ({
      id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : `st_${rid()}`,
      name: String(s.name || `Staff ${i + 1}`).slice(0, 60), phone: String(s.phone || '').replace(/\D/g, '').slice(0, 15), title: String(s.title || '').slice(0, 40),
      active: s.active !== false, hours: s.hours ? cleanHours(s.hours) : null, color: /^#[0-9a-f]{6}$/i.test(String(s.color)) ? String(s.color) : ['#3B6BF5', '#0E9F6E', '#E0457B', '#F2711C', '#8B5CF6', '#06B6D4'][i % 6],
    }));
  }
  const staffIds = new Set(d.staff.map((s) => s.id));
  if (Array.isArray(input.services)) {
    const seen = new Set<string>();
    d.services = (input.services as Record<string, unknown>[]).slice(0, 60).map((s, i) => {
      let code = String(s.code || s.name || `SVC${i + 1}`).toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 16) || `SVC${i + 1}`;
      while (seen.has(code)) code = `${code.slice(0, 13)}${i}`;
      seen.add(code);
      return {
        code, name: String(s.name || code).slice(0, 60), duration: Math.min(480, Math.max(5, Math.round(Number(s.duration) || 30))),
        buffer: Math.min(240, Math.max(0, Math.round(Number(s.buffer) || 0))), price: Math.max(0, Math.round(Number(s.price) || 0)),
        priceNote: String(s.priceNote || '').slice(0, 60), description: String(s.description || '').slice(0, 200),
        staffIds: Array.isArray(s.staffIds) ? (s.staffIds as unknown[]).map(String).filter((x) => staffIds.has(x)) : [], active: s.active !== false,
      };
    });
  } else d.services = d.services.map((s) => ({ ...s, staffIds: s.staffIds.filter((x) => staffIds.has(x)) }));
  if (input.hours) d.hours = cleanHours(input.hours);
  if (Array.isArray(input.timeOff)) {
    d.timeOff = (input.timeOff as Record<string, unknown>[]).slice(0, 200).filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(String(t.date))).map((t) => ({
      id: typeof t.id === 'string' && t.id ? t.id : `to_${rid()}`, staffId: t.staffId && staffIds.has(String(t.staffId)) ? String(t.staffId) : null, date: String(t.date),
      from: HM_RE.test(String(t.from)) ? String(t.from) : null, to: HM_RE.test(String(t.to)) ? String(t.to) : null, note: String(t.note || '').slice(0, 80),
    }));
  }
  if (input.settings && typeof input.settings === 'object') {
    const s = input.settings as Record<string, unknown>;
    const n = (k: keyof BookSettings, lo: number, hi: number) => (s[k] === undefined ? cur.settings[k] : Math.min(hi, Math.max(lo, Math.round(Number(s[k]) || 0))));
    d.settings = {
      ...cur.settings, slotStepMin: [5, 10, 15, 20, 30, 60].includes(Number(s.slotStepMin)) ? Number(s.slotStepMin) : cur.settings.slotStepMin,
      holdMinutes: n('holdMinutes', 2, 30), leadTimeMin: n('leadTimeMin', 0, 2880), horizonDays: n('horizonDays', 1, 90), cancelCutoffHours: n('cancelCutoffHours', 0, 72), maxOffer: n('maxOffer', 3, 10),
    };
  }
  return d;
}
