/**
 * Reminders and follow-ups. Rules decide timing and eligibility; nothing here is left to chance:
 * - confirmed appointment → reminders 24 h and 2 h before (tied to the appointment version, so a reschedule or
 *   cancellation silently retires the old ones);
 * - a customer who stops replying mid-conversation → up to three gentle nudges (2 h, 1 day, 3 days by default);
 * - no-show → one offer to rebook; attended → optional thank-you / review request.
 * Every job is re-checked when it runs: opt-out, human takeover, reply since, appointment state and version,
 * quiet hours and the WhatsApp 24-hour window (Meta needs an approved template outside it).
 */
import type { BotData } from '../bot/store';
import { fmtWhen, localParts, hmToMin, type Appt, type BookData } from './booking';
import { channelReady, sendMeta, sendMetaTemplate, sendWishper, type ChannelName } from './channels';
import {
  DEFAULT_AUTOMATION, addMessage, cancelJobs, loadBook, loadCrm, loadJobs, noteMessage, saveCrm, saveJobs, schedule,
  type Automation, type Contact, type CrmData, type Job,
} from './crm';
import { kv } from './kv';
import { withTenantLock } from './lock';
import { PRESETS } from './presets';
import { effectiveChannel, getPlatform, getTenantData, listTenants, type Tenant } from './tenants';
import { bump } from './stats';

const MIN = 60000, HOUR = 3600000;
const iso = (ms: number) => new Date(ms).toISOString();
export const automationOf = (t: Tenant): Automation => ({ ...DEFAULT_AUTOMATION, ...(t.automation || {}) });

/* ---------------- scheduling (pure; call inside the tenant lock) ---------------- */

export function planReminders(jobs: Job[], a: Appt, auto: Automation, now: number) {
  const start = Date.parse(a.start);
  const add = (kind: 'reminder_24h' | 'reminder_2h', before: number) => {
    const due = start - before;
    if (due <= now + 5 * MIN) return; // too late for this reminder
    schedule(jobs, { kind, phone: a.phone, ref: a.id, refVersion: a.version, step: 0, dueAt: iso(due), dedup: `${kind}:${a.id}:v${a.version}` });
  };
  if (auto.reminder24h && start - now > 26 * HOUR) add('reminder_24h', 24 * HOUR);
  if (auto.reminder2h) add('reminder_2h', 2 * HOUR);
}

export function onAppointmentChange(jobs: Job[], a: Appt, auto: Automation, now: number) {
  cancelJobs(jobs, (j) => j.ref === a.id && (j.kind === 'reminder_24h' || j.kind === 'reminder_2h') && j.refVersion !== a.version, `appointment changed (v${a.version})`);
  if (a.state === 'confirmed') planReminders(jobs, a, auto, now);
  else cancelJobs(jobs, (j) => j.ref === a.id && j.kind.startsWith('reminder'), `appointment ${a.state}`);
  if (a.state === 'no_show' && auto.noShowRebook) {
    schedule(jobs, { kind: 'noshow_rebook', phone: a.phone, ref: a.id, refVersion: a.version, step: 0, dueAt: iso(now + 30 * MIN), dedup: `noshow:${a.id}` });
  }
  if (a.state === 'attended') {
    cancelJobs(jobs, (j) => j.ref === a.id && j.kind === 'noshow_rebook', 'marked attended');
    if (auto.feedback) schedule(jobs, { kind: 'feedback', phone: a.phone, ref: a.id, refVersion: a.version, step: 0, dueAt: iso(now + auto.feedbackAfterMin * MIN), dedup: `feedback:${a.id}` });
  }
}

/** The customer said something: any waiting nudge is no longer needed. */
export function onCustomerMessage(jobs: Job[], phone: string) {
  // waiting nudges are simply dropped (not logged): replying is the normal case
  for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].phone === phone && jobs[i].kind === 'nudge' && jobs[i].status === 'pending') jobs.splice(i, 1);
}

/** After a bot turn that left the customer mid-conversation, schedule the first nudge. */
export function planNudge(jobs: Job[], phone: string, auto: Automation, now: number, step = 0) {
  if (!auto.nudges || step >= auto.nudgeAfterMin.length) return;
  schedule(jobs, { kind: 'nudge', phone, ref: null, refVersion: null, step, dueAt: iso(now + auto.nudgeAfterMin[step] * MIN), dedup: `nudge:${phone}:${now}:${step}` });
}

/** Stop everything for a phone (opt-out). */
export function stopAll(jobs: Job[], phone: string, reason: string) { return cancelJobs(jobs, (j) => j.phone === phone, reason); }

/* ---------------- running due jobs ---------------- */

function inQuiet(auto: Automation, ms: number, off: number) {
  const m = localParts(ms, off).min, s = hmToMin(auto.quietStart), e = hmToMin(auto.quietEnd);
  return s === e ? false : s < e ? m >= s && m < e : m >= s || m < e;
}
function quietEndAfter(auto: Automation, ms: number, off: number) {
  const { date, min } = localParts(ms, off);
  const e = hmToMin(auto.quietEnd);
  const base = Date.parse(`${date}T00:00:00Z`) - off * MIN;
  let t = base + e * MIN;
  if (min >= e) t += 24 * HOUR;
  return t;
}

type Ctx = { t: Tenant; crm: CrmData; book: BookData; bot: BotData | null; auto: Automation; channel: ChannelName; now: number; shop: { name: string; address: string; reviewUrl?: string } };

function compose(j: Job, c: Ctx): { text: string } | { skip: string } {
  const ct = c.crm.contacts[j.phone];
  const first = ct?.name ? ` ${ct.name.split(' ')[0]}` : '';
  const off = c.book.settings.utcOffsetMinutes;
  const word = PRESETS[c.t.template]?.word || 'appointment';
  if (j.kind === 'reminder_24h' || j.kind === 'reminder_2h') {
    const a = j.ref ? c.book.appts[j.ref] : null;
    if (!a) return { skip: 'appointment not found' };
    if (a.state !== 'confirmed') return { skip: `appointment ${a.state}` };
    if (a.version !== j.refVersion) return { skip: 'appointment changed' };
    if (Date.parse(a.start) <= c.now) return { skip: 'appointment already started' };
    const when = fmtWhen(Date.parse(a.start), off, c.now);
    return { text: `⏰ Reminder${first ? `,${first}` : ''}: your ${word} at *${c.shop.name}* is *${when}*.\n${a.serviceName} · ${a.staffName} · Booking ${a.id}${c.shop.address ? `\n📍 ${c.shop.address}` : ''}\n\nReply *Hi* to reschedule or cancel.` };
  }
  if (j.kind === 'nudge') {
    const cv = c.crm.convs[j.phone];
    if (cv?.owner === 'human') return { skip: 'a person is handling this chat' };
    if (ct?.lastInboundAt && Date.parse(ct.lastInboundAt) > Date.parse(j.createdAt)) return { skip: 'customer replied' };
    const open = Object.values(c.crm.leads).find((l) => l.phone === j.phone && ['booked', 'attended', 'lost'].includes(l.stage) && Date.parse(l.updatedAt) > Date.parse(j.createdAt) - 60 * MIN);
    if (open) return { skip: `lead ${open.stage}` };
    const mid = ct?.flow && ct.flow.state !== 'idle' ? true : c.bot ? !['idle', 'new'].includes(c.bot.customers[j.phone]?.state || 'idle') : false;
    if (!mid) return { skip: 'conversation finished' };
    const lines = [
      `Hi${first}! 👋 Just checking, would you like to finish your ${PRESETS[c.t.template] ? `${word} booking` : 'order'} with *${c.shop.name}*? Reply *Hi* to continue.`,
      `Hi${first}, your ${PRESETS[c.t.template] ? word : 'order'} with *${c.shop.name}* is still waiting for you. Reply *Hi* and I’ll help you finish in a minute.`,
      `Last reminder from *${c.shop.name}*${first ? `,${first}` : ''}: reply *Hi* anytime when you’re ready. Reply *STOP* if you don’t want these messages.`,
    ];
    return { text: lines[Math.min(j.step, 2)] };
  }
  if (j.kind === 'noshow_rebook') {
    const a = j.ref ? c.book.appts[j.ref] : null;
    if (!a || a.state !== 'no_show') return { skip: 'no longer a no-show' };
    const newer = Object.values(c.book.appts).some((x) => x.phone === a.phone && x.state === 'confirmed' && x.createdAt > a.createdAt);
    if (newer) return { skip: 'already rebooked' };
    return { text: `Hi${first}, we missed you at *${c.shop.name}* today. 🙂 Would you like to book a new time? Reply *Hi* and pick a slot that suits you.` };
  }
  if (j.kind === 'feedback') {
    const a = j.ref ? c.book.appts[j.ref] : null;
    if (!a || a.state !== 'attended') return { skip: 'not attended' };
    return { text: `Thank you for visiting *${c.shop.name}*${first ? `,${first}` : ''}! 🙏${c.shop.reviewUrl ? `\nIf you have a minute, a Google review helps us a lot: ${c.shop.reviewUrl}` : '\nWe hope to see you again soon.'}` };
  }
  return { skip: 'unknown job' };
}

/** Sends a follow-up respecting the channel's rules. Meta outside the 24-hour window uses the approved template. */
export async function sendFollowUp(t: Tenant, channel: ChannelName, auto: Automation, contact: Contact | undefined, to: string, text: string, shopName: string) {
  if (channel === 'wishper') return sendWishper(to, text, t.wishperSession || undefined);
  const inWindow = contact?.lastInboundAt && Date.now() - Date.parse(contact.lastInboundAt) < 24 * HOUR - 5 * MIN;
  if (inWindow) return sendMeta(to, { type: 'text', text }, t.metaPhoneNumberId || undefined);
  return sendMetaTemplate(to, auto.metaTemplate, auto.metaTemplateLang, [shopName, text.replace(/\*/g, '')], t.metaPhoneNumberId || undefined);
}

/** Runs the tenant's due jobs (at most `max` per call). */
export async function runDue(t: Tenant, now = Date.now(), max = 12) {
  const p = await getPlatform();
  const channel = effectiveChannel(t, p);
  const auto = automationOf(t);
  const out = { sent: 0, skipped: 0, failed: 0, deferred: 0 };
  if (t.status === 'suspended') return out;
  const sends: { job: Job; to: string; text: string; contact?: Contact }[] = [];
  let ctxShop = { name: t.businessName, address: '', reviewUrl: '' as string | undefined };

  await withTenantLock(t.id, async () => {
    const [crm, jobs, book, data] = await Promise.all([loadCrm(t.id), loadJobs(t.id), loadBook(t.id, t.template), getTenantData(t)]);
    const due = jobs.filter((j) => j.status === 'pending' && Date.parse(j.dueAt) <= now).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, max);
    if (!due.length) return;
    const shop = { name: data.settings.name || t.businessName, address: data.settings.address || '', reviewUrl: data.settings.reviewUrl };
    ctxShop = shop;
    const c: Ctx = { t, crm, book, bot: PRESETS[t.template] ? null : data, auto, channel, now, shop };
    const off = book.settings.utcOffsetMinutes;
    for (const j of due) {
      const ct = crm.contacts[j.phone];
      if (ct && !ct.consent.optIn) { j.status = 'skipped'; j.result = 'contact opted out or no consent'; out.skipped++; continue; }
      if (!channelReady(channel)) { j.result = `${channel} keys missing`; j.attempts++; if (j.attempts >= 3) { j.status = 'failed'; out.failed++; } continue; }
      if (inQuiet(auto, now, off)) {
        const later = quietEndAfter(auto, now, off);
        const limit = j.kind.startsWith('reminder') && j.ref && book.appts[j.ref] ? Date.parse(book.appts[j.ref].start) - 30 * MIN : Infinity;
        if (later < limit) { j.dueAt = iso(later); j.result = 'moved out of quiet hours'; out.deferred++; continue; }
        if (j.kind !== 'reminder_2h') { j.status = 'skipped'; j.result = 'quiet hours until the appointment'; out.skipped++; continue; }
      }
      const m = compose(j, c);
      if ('skip' in m) { j.status = 'skipped'; j.result = m.skip; out.skipped++; continue; }
      j.status = 'sent'; j.attempts++; j.result = 'sending';
      sends.push({ job: j, to: j.phone, text: m.text, contact: ct });
      noteMessage(crm, j.phone, 'out', m.text);
      if (j.kind === 'nudge') planNudge(jobs, j.phone, auto, now, j.step + 1);
    }
    await Promise.all([saveJobs(t.id, jobs), saveCrm(t.id, crm)]);
  });

  // send outside the lock, then record results
  const results: Record<string, { ok: boolean; error?: string }> = {};
  for (const s of sends) {
    try {
      await sendFollowUp(t, channel, auto, s.contact, s.to, s.text, ctxShop.name);
      results[s.job.id] = { ok: true }; out.sent++;
      await addMessage(t.id, s.to, { at: new Date().toISOString(), dir: 'out', by: `automation:${s.job.kind}`, text: s.text, status: 'sent' });
      await bump('out', t.id);
    } catch (e) {
      results[s.job.id] = { ok: false, error: (e as Error).message }; out.failed++;
      await addMessage(t.id, s.to, { at: new Date().toISOString(), dir: 'out', by: `automation:${s.job.kind}`, text: s.text, status: 'failed', error: (e as Error).message });
      await bump('err', t.id);
    }
  }
  if (sends.length) {
    await withTenantLock(t.id, async () => {
      const jobs = await loadJobs(t.id);
      for (const j of jobs) {
        const r = results[j.id];
        if (!r) continue;
        if (r.ok) j.result = 'sent';
        else if (j.attempts < 3) { j.status = 'pending'; j.dueAt = iso(Date.now() + 5 * MIN * 2 ** (j.attempts - 1)); j.result = `retrying: ${r.error}`; }
        else { j.status = 'failed'; j.result = r.error || 'failed'; }
      }
      await saveJobs(t.id, jobs);
    });
  }
  return out;
}

/** Runs due jobs for every tenant. Throttled so frequent callers (webhooks, page loads, cron) don't pile up. */
export async function tickAll(opts: { force?: boolean } = {}) {
  if (!opts.force && !(await kv.claim('pa:tick', 45000))) return { ran: false };
  const tenants = (await listTenants()).filter((t) => t.status !== 'suspended');
  const res: Record<string, unknown> = {};
  for (const t of tenants) {
    try { res[t.id] = await runDue(t); } catch (e) { res[t.id] = { error: (e as Error).message }; }
  }
  return { ran: true, tenants: res };
}

