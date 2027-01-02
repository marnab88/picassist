/**
 * Contacts, leads, conversations (inbox) and follow-up jobs for one tenant.
 * A contact is one WhatsApp number. A lead is one enquiry with a stage; repeat enquiries reuse the open lead.
 * A conversation is owned by the bot or by a person; while a person owns it the bot stays quiet.
 * All writes happen inside the tenant lock; every record change keeps its history.
 */
import { kv } from './kv';
import type { BookData } from './booking';
import { PRESETS, emptyBook } from './presets';

export type Source = 'whatsapp' | 'ad' | 'qr' | 'website' | 'walk-in' | 'phone' | 'referral' | 'manual' | 'unknown';
export type Consent = { optIn: boolean; at: string | null; source: string; optOutAt: string | null };
export type Flow = { state: string; data: Record<string, string> };
export type Contact = {
  phone: string; name: string | null; source: Source; adRef: string | null; language: string; tags: string[];
  consent: Consent; createdAt: string; lastInboundAt: string | null; lastOutboundAt: string | null; notes: string; flow?: Flow;
};

export type LeadStage = 'new' | 'engaged' | 'qualified' | 'booking' | 'booked' | 'attended' | 'no_show' | 'lost';
export const STAGES: LeadStage[] = ['new', 'engaged', 'qualified', 'booking', 'booked', 'attended', 'no_show', 'lost'];
export const OPEN_STAGES: LeadStage[] = ['new', 'engaged', 'qualified', 'booking', 'booked', 'no_show'];
export type LeadEvent = { at: string; by: string; type: string; from?: string; to?: string; note?: string };
export type Lead = {
  id: string; phone: string; name: string; stage: LeadStage; source: Source; interest: string; answers: Record<string, string>;
  owner: string | null; nextAction: { at: string; text: string } | null; lostReason: string; value: number;
  apptIds: string[]; orderCodes: string[]; createdAt: string; updatedAt: string; closedAt: string | null; events: LeadEvent[];
};
export type Conv = {
  phone: string; owner: 'bot' | 'human'; ownerUser: string | null; unread: number; lastMessageAt: string; lastPreview: string;
  lastDir: 'in' | 'out'; handoffReason: string; version: number;
};
export type CrmData = { contacts: Record<string, Contact>; leads: Record<string, Lead>; convs: Record<string, Conv>; seq: number };

export type Msg = { at: string; dir: 'in' | 'out'; by: string; text: string; status?: 'sent' | 'failed' | 'blocked'; error?: string };

export type JobKind = 'reminder_24h' | 'reminder_2h' | 'nudge' | 'noshow_rebook' | 'feedback';
export type Job = {
  id: string; kind: JobKind; phone: string; ref: string | null; refVersion: number | null; step: number;
  dueAt: string; createdAt: string; status: 'pending' | 'sent' | 'skipped' | 'failed'; attempts: number; result: string; dedup: string;
};

export type Automation = {
  reminder24h: boolean; reminder2h: boolean; nudges: boolean; nudgeAfterMin: number[]; noShowRebook: boolean;
  feedback: boolean; feedbackAfterMin: number; quietStart: string; quietEnd: string; handoffAlert: boolean;
  metaTemplate: string; metaTemplateLang: string;
};
export const DEFAULT_AUTOMATION: Automation = {
  reminder24h: true, reminder2h: true, nudges: true, nudgeAfterMin: [120, 1440, 4320], noShowRebook: true,
  feedback: true, feedbackAfterMin: 120, quietStart: '21:00', quietEnd: '09:00', handoffAlert: true,
  metaTemplate: 'order_update', metaTemplateLang: 'en',
};

export const CK = {
  crm: (t: string) => `pa:t:${t}:crm`,
  book: (t: string) => `pa:t:${t}:book`,
  jobs: (t: string) => `pa:t:${t}:jobs`,
  msgs: (t: string, phone: string) => `pa:t:${t}:m:${phone}`,
};

const nowIso = () => new Date().toISOString();

/* ---------------- load / save ---------------- */

export async function loadCrm(tid: string): Promise<CrmData> {
  return (await kv.get<CrmData>(CK.crm(tid))) || { contacts: {}, leads: {}, convs: {}, seq: 1000 };
}
export async function saveCrm(tid: string, c: CrmData) { await kv.set(CK.crm(tid), c); }

export async function loadBook(tid: string, template: string): Promise<BookData> {
  return (await kv.get<BookData>(CK.book(tid))) || (PRESETS[template] ? PRESETS[template].book() : emptyBook());
}
export async function saveBook(tid: string, b: BookData) { await kv.set(CK.book(tid), b); }

export async function loadJobs(tid: string): Promise<Job[]> { return (await kv.get<Job[]>(CK.jobs(tid))) || []; }
export async function saveJobs(tid: string, jobs: Job[]) {
  // keep every pending job and the latest 300 finished ones
  const pending = jobs.filter((j) => j.status === 'pending');
  const done = jobs.filter((j) => j.status !== 'pending').sort((a, b) => b.dueAt.localeCompare(a.dueAt)).slice(0, 300);
  await kv.set(CK.jobs(tid), [...pending, ...done]);
}

export async function messages(tid: string, phone: string, n = 200) { return (await kv.list<Msg>(CK.msgs(tid, phone), n)).reverse(); }
export async function addMessage(tid: string, phone: string, m: Msg) { await kv.push(CK.msgs(tid, phone), m, 500); }

/* ---------------- contacts & conversations ---------------- */

export function ensureContact(c: CrmData, phone: string, patch: Partial<Contact> = {}): Contact {
  const cur = c.contacts[phone];
  if (cur) {
    // keep the first known source; fill a missing name
    if (patch.name && !cur.name) cur.name = patch.name;
    if (patch.adRef && !cur.adRef) cur.adRef = patch.adRef;
    return cur;
  }
  const ct: Contact = {
    phone, name: patch.name || null, source: patch.source || 'whatsapp', adRef: patch.adRef || null, language: 'en', tags: [],
    consent: patch.consent || { optIn: patch.source === 'whatsapp' || !patch.source, at: nowIso(), source: patch.source === 'whatsapp' || !patch.source ? 'customer messaged first' : 'not given', optOutAt: null },
    createdAt: nowIso(), lastInboundAt: null, lastOutboundAt: null, notes: '',
  };
  c.contacts[phone] = ct;
  return ct;
}

export function ensureConv(c: CrmData, phone: string): Conv {
  return (c.convs[phone] ||= { phone, owner: 'bot', ownerUser: null, unread: 0, lastMessageAt: nowIso(), lastPreview: '', lastDir: 'in', handoffReason: '', version: 1 });
}

export function noteMessage(c: CrmData, phone: string, dir: 'in' | 'out', text: string, at = nowIso()) {
  const cv = ensureConv(c, phone);
  cv.lastMessageAt = at; cv.lastPreview = text.replace(/\s+/g, ' ').slice(0, 120); cv.lastDir = dir;
  const ct = c.contacts[phone];
  if (dir === 'in') { if (cv.owner === 'human') cv.unread += 1; if (ct) ct.lastInboundAt = at; }
  else if (ct) ct.lastOutboundAt = at;
}

export function takeOver(c: CrmData, phone: string, user: string, reason: string, expectVersion?: number) {
  const cv = ensureConv(c, phone);
  if (expectVersion !== undefined && cv.version !== expectVersion) throw Object.assign(new Error('Someone else changed this chat. Refresh and try again.'), { status: 409 });
  cv.owner = 'human'; cv.ownerUser = user; cv.handoffReason = reason; cv.version += 1;
  const l = openLead(c, phone);
  if (l) addEvent(l, user, 'handoff', { note: reason });
  return cv;
}

export function resumeBot(c: CrmData, phone: string, user: string, expectVersion?: number) {
  const cv = ensureConv(c, phone);
  if (expectVersion !== undefined && cv.version !== expectVersion) throw Object.assign(new Error('Someone else changed this chat. Refresh and try again.'), { status: 409 });
  cv.owner = 'bot'; cv.ownerUser = null; cv.handoffReason = ''; cv.unread = 0; cv.version += 1;
  const ct = c.contacts[phone];
  if (ct) ct.flow = { state: 'idle', data: {} };
  const l = openLead(c, phone);
  if (l) addEvent(l, user, 'resumed', { note: 'Bot answering again' });
  return cv;
}

export function optOut(c: CrmData, phone: string, by: string) {
  const ct = ensureContact(c, phone);
  ct.consent = { ...ct.consent, optIn: false, optOutAt: nowIso(), source: `opted out (${by})` };
  const l = openLead(c, phone);
  if (l) { l.nextAction = null; addEvent(l, by, 'opt_out'); }
}
export function optIn(c: CrmData, phone: string, by: string, source: string) {
  const ct = ensureContact(c, phone);
  ct.consent = { optIn: true, at: nowIso(), source, optOutAt: null };
  const l = openLead(c, phone);
  if (l) addEvent(l, by, 'opt_in', { note: source });
}

/* ---------------- leads ---------------- */

export function addEvent(l: Lead, by: string, type: string, extra: Partial<LeadEvent> = {}) {
  l.events.push({ at: nowIso(), by, type, ...extra });
  if (l.events.length > 80) l.events = l.events.slice(-80);
  l.updatedAt = nowIso();
}

/** The open lead for a phone (not attended/lost, touched in the last 45 days), if any. */
export function openLead(c: CrmData, phone: string): Lead | null {
  const cutoff = Date.now() - 45 * 864e5;
  return Object.values(c.leads)
    .filter((l) => l.phone === phone && OPEN_STAGES.includes(l.stage) && Date.parse(l.updatedAt) > cutoff)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] || null;
}

export function createLead(c: CrmData, phone: string, input: { name?: string; source?: Source; interest?: string; by: string; stage?: LeadStage }): Lead {
  c.seq = (c.seq || 1000) + 1;
  const ct = c.contacts[phone];
  const l: Lead = {
    id: `LD-${c.seq}`, phone, name: input.name || ct?.name || '', stage: input.stage || 'new', source: input.source || ct?.source || 'whatsapp',
    interest: input.interest || '', answers: {}, owner: null, nextAction: null, lostReason: '', value: 0, apptIds: [], orderCodes: [],
    createdAt: nowIso(), updatedAt: nowIso(), closedAt: null, events: [{ at: nowIso(), by: input.by, type: 'created', to: input.stage || 'new' }],
  };
  c.leads[l.id] = l;
  return l;
}

export function leadFor(c: CrmData, phone: string, by = 'bot'): Lead {
  return openLead(c, phone) || createLead(c, phone, { by });
}

const RANK: Record<LeadStage, number> = { new: 0, engaged: 1, qualified: 2, booking: 3, booked: 4, no_show: 4, attended: 5, lost: 5 };

/** Moves a lead to a stage. Automatic moves only go forward (force for staff edits and outcomes). */
export function setStage(l: Lead, to: LeadStage, by: string, opts: { force?: boolean; note?: string } = {}) {
  if (l.stage === to) return false;
  if (!opts.force && RANK[to] < RANK[l.stage]) return false;
  addEvent(l, by, 'stage', { from: l.stage, to, note: opts.note });
  l.stage = to;
  l.closedAt = to === 'attended' || to === 'lost' ? nowIso() : null;
  return true;
}

export function cleanLeadPatch(input: Record<string, unknown>) {
  const out: Partial<Lead> & { note?: string } = {};
  if (typeof input.name === 'string') out.name = input.name.trim().slice(0, 80);
  if (typeof input.interest === 'string') out.interest = input.interest.trim().slice(0, 120);
  if (typeof input.stage === 'string' && (STAGES as string[]).includes(input.stage)) out.stage = input.stage as LeadStage;
  if (typeof input.owner === 'string' || input.owner === null) out.owner = (input.owner as string | null) || null;
  if (typeof input.lostReason === 'string') out.lostReason = input.lostReason.slice(0, 120);
  if (input.value !== undefined) out.value = Math.max(0, Math.round(Number(input.value) || 0));
  if (input.nextAction === null) out.nextAction = null;
  else if (input.nextAction && typeof input.nextAction === 'object') {
    const n = input.nextAction as { at?: string; text?: string };
    if (n.at && !Number.isNaN(Date.parse(n.at))) out.nextAction = { at: new Date(n.at).toISOString(), text: String(n.text || 'Follow up').slice(0, 120) };
  }
  if (typeof input.note === 'string' && input.note.trim()) out.note = input.note.trim().slice(0, 500);
  if (typeof input.source === 'string') out.source = input.source as Source;
  return out;
}

/* ---------------- jobs ---------------- */

const rid = () => Math.random().toString(36).slice(2, 10);

export function schedule(jobs: Job[], j: Omit<Job, 'id' | 'createdAt' | 'status' | 'attempts' | 'result'>) {
  if (jobs.some((x) => x.dedup === j.dedup && x.status === 'pending')) return null;
  if (jobs.some((x) => x.dedup === j.dedup && x.status === 'sent')) return null;
  const job: Job = { ...j, id: `j_${rid()}`, createdAt: nowIso(), status: 'pending', attempts: 0, result: '' };
  jobs.push(job);
  return job;
}

export function cancelJobs(jobs: Job[], match: (j: Job) => boolean, reason: string) {
  let n = 0;
  for (const j of jobs) if (j.status === 'pending' && match(j)) { j.status = 'skipped'; j.result = reason; n++; }
  return n;
}

export function cleanAutomation(input: Record<string, unknown>, cur: Automation): Automation {
  const hm = (v: unknown, d: string) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
  const b = (k: keyof Automation) => (typeof input[k] === 'boolean' ? (input[k] as boolean) : (cur[k] as boolean));
  return {
    reminder24h: b('reminder24h'), reminder2h: b('reminder2h'), nudges: b('nudges'), noShowRebook: b('noShowRebook'), feedback: b('feedback'), handoffAlert: b('handoffAlert'),
    nudgeAfterMin: Array.isArray(input.nudgeAfterMin) ? (input.nudgeAfterMin as unknown[]).map((n) => Math.min(20160, Math.max(30, Math.round(Number(n) || 0)))).filter(Boolean).slice(0, 3).sort((x, y) => x - y) : cur.nudgeAfterMin,
    feedbackAfterMin: input.feedbackAfterMin !== undefined ? Math.min(4320, Math.max(15, Math.round(Number(input.feedbackAfterMin) || 120))) : cur.feedbackAfterMin,
    quietStart: hm(input.quietStart, cur.quietStart), quietEnd: hm(input.quietEnd, cur.quietEnd),
    metaTemplate: typeof input.metaTemplate === 'string' && /^[a-z0-9_]{1,60}$/.test(input.metaTemplate) ? input.metaTemplate : cur.metaTemplate,
    metaTemplateLang: typeof input.metaTemplateLang === 'string' && /^[a-z]{2}(_[A-Z]{2})?$/.test(input.metaTemplateLang) ? input.metaTemplateLang : cur.metaTemplateLang,
  };
}
