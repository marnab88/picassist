'use client';

/** Business app API client: session cookie; 401 → sign-in page. */
export async function bapi<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/app${path}`, {
    method: init.method || 'GET', credentials: 'same-origin', cache: 'no-store',
    headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const j = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (res.status === 401 && path !== '/auth') location.href = `/app/login?next=${encodeURIComponent(location.pathname + location.search)}`;
  if (!res.ok) throw Object.assign(new Error(j.error || `Error ${res.status}`), { code: j.code, status: res.status });
  return j;
}

export type Role = 'admin' | 'receptionist' | 'staff';
export type Me = {
  user: { username: string; name: string; role: Role; staffId: string | null; impersonatedBy?: string } | null;
  tenant?: { id: string; businessName: string; template: string; status: string; trialEndsAt?: string | null; connected?: boolean; selfSignup?: boolean; appointment: boolean; label: string; word: string; staffWord: string };
};
export type Stage = 'new' | 'engaged' | 'qualified' | 'booking' | 'booked' | 'attended' | 'no_show' | 'lost';
export type LeadEvent = { at: string; by: string; type: string; from?: string; to?: string; note?: string };
export type Lead = {
  id: string; phone: string; name: string; stage: Stage; source: string; interest: string; answers: Record<string, string>;
  owner: string | null; nextAction: { at: string; text: string } | null; lostReason: string; value: number; apptIds: string[]; orderCodes: string[];
  createdAt: string; updatedAt: string; closedAt: string | null; events: LeadEvent[]; contactName?: string | null; optedOut?: boolean; convOwner?: 'bot' | 'human';
};
export type Appt = {
  id: string; phone: string; name: string; serviceCode: string; serviceName: string; staffId: string; staffName: string; start: string; end: string;
  state: 'confirmed' | 'checked_in' | 'attended' | 'no_show' | 'cancelled'; source: string; leadId: string | null; price: number; notes: string; version: number;
  createdAt: string; history: { at: string; by: string; action: string; note?: string }[];
};
export type Service = { code: string; name: string; duration: number; buffer: number; price: number; priceNote?: string; description?: string; staffIds: string[]; active: boolean };
export type Staff = { id: string; name: string; phone: string; title: string; active: boolean; hours: Record<string, [string, string][]> | null; color: string };
export type Msg = { at: string; dir: 'in' | 'out'; by: string; text: string; status?: string; error?: string };

export const STAGES: { key: Stage; label: string; color: string }[] = [
  { key: 'new', label: 'New', color: '#64748B' }, { key: 'engaged', label: 'Engaged', color: '#3B6BF5' },
  { key: 'qualified', label: 'Qualified', color: '#8B5CF6' }, { key: 'booking', label: 'Booking', color: '#F59E0B' },
  { key: 'booked', label: 'Booked', color: '#0E9F6E' }, { key: 'attended', label: 'Attended', color: '#047857' },
  { key: 'no_show', label: 'No-show', color: '#E5484D' }, { key: 'lost', label: 'Lost', color: '#94A3B8' },
];
export const stageOf = (k: string) => STAGES.find((s) => s.key === k) || STAGES[0];
export const SOURCES = ['whatsapp', 'ad', 'qr', 'website', 'walk-in', 'phone', 'referral', 'manual', 'unknown'];
export const SOURCE_LABEL: Record<string, string> = { whatsapp: 'WhatsApp', ad: 'Ad', qr: 'QR code', website: 'Website', 'walk-in': 'Walk-in', phone: 'Phone call', referral: 'Referral', manual: 'Manual', unknown: 'Unknown' };
export const LOST_REASONS = ['Not interested', 'Price too high', 'Chose someone else', 'Unreachable', 'Wrong number', 'Duplicate', 'Order cancelled', 'Other'];

const IST = 330 * 60000;
/** Local (tenant, IST by default) date helpers. */
export const localDate = (ms: number, off = IST) => new Date(ms + off).toISOString().slice(0, 10);
export const localMin = (ms: number, off = IST) => { const d = new Date(ms + off); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const fmtT = (ms: number, off = IST) => { const m = localMin(ms, off), h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h >= 12 ? 'pm' : 'am'}`; };
export const fmtD = (date: string, today?: string) => {
  if (today && date === today) return 'Today';
  if (today && date === addDays(today, 1)) return 'Tomorrow';
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
};
export const phoneFmt = (p: string) => (p.startsWith('91') && p.length === 12 ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : `+${p}`);
export const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join('') || '#';
