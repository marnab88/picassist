/**
 * Live WhatsApp runtime on Vercel, for many tenants. An incoming message is matched to its tenant (by Wishper
 * session code or Meta phone number id), recorded in the inbox and the lead CRM, answered by the right bot
 * (ordering bot for shops, appointment bot for clinics / coaching / real estate) unless a person owns the chat,
 * and reminders / follow-ups are planned. Replies go out through the tenant's channel. State lives in Redis.
 */
import { BotEngine, normalizePhone } from '../bot/engine';
import { MemoryStore, TEMPLATES, type BotData } from '../bot/store';
import type { InMessage, Outgoing } from '../bot/types';
import { kv } from './kv';
import { channelReady, sendMeta, sendMetaTemplate, sendWishper, type ChannelName } from './channels';
import { parseReply, renderText, type Menu } from './textmode';
import { TK, effectiveChannel, getPlatform, getTenantData, routeTenant, saveTenantData, touchTenant, type Tenant } from './tenants';
import { bump } from './stats';
import { withTenantLock, BusyError } from './lock';
import {
  addEvent, addMessage, ensureContact, ensureConv, leadFor, loadBook, loadCrm, loadJobs, noteMessage, optIn, optOut,
  saveBook, saveCrm, saveJobs, setStage, takeOver, type CrmData, type Lead,
} from './crm';
import { cleanupHolds } from './booking';
import { ApptBot } from './apptbot';
import { PRESETS } from './presets';
import { automationOf, onAppointmentChange, onCustomerMessage, planNudge, stopAll, tickAll } from './followups';

export type LogEntry = { at: string; dir: 'in' | 'out' | 'error'; channel: ChannelName; phone: string; text: string; tenant?: string; tenantName?: string };

const seenKey = (id: string) => `pa:seen:${id}`;
const STOP = /^\s*(stop|unsubscribe|opt ?out|stop messages|band karo|mat bhejo)\s*[.!]*\s*$/i;
const START = /^\s*(start|unstop|subscribe|opt ?in)\s*[.!]*\s*$/i;
const HUMAN = /\b(talk|speak|connect|chat)\b.*\b(human|person|staff|team|someone|owner|manager|agent|receptionist)\b|^\s*(staff|human|agent|call me|receptionist)\s*$/i;

export async function tenantLog(id: string, n = 100) { return kv.list<LogEntry>(TK.log(id), n); }
export async function globalLog(n = 50) { return kv.list<LogEntry>(TK.globalLog, n); }

async function log(t: Tenant | null, e: Omit<LogEntry, 'at' | 'tenant' | 'tenantName'>) {
  const entry: LogEntry = { ...e, at: new Date().toISOString(), tenant: t?.id, tenantName: t?.businessName };
  await Promise.all([
    t ? kv.push(TK.log(t.id), entry, 300) : Promise.resolve(),
    kv.push(TK.globalLog, entry, 300),
    bump(e.dir === 'error' ? 'err' : e.dir, t?.id),
  ]).catch(() => {});
}

/** A platform-level note in the live feed (e.g. a rejected webhook call). */
export async function logSystem(channel: ChannelName, phone: string, text: string) {
  await log(null, { dir: 'error', channel, phone: phone || '–', text });
}

const preview = (m: Outgoing['message']) => m.type === 'text' ? m.text : m.type === 'buttons' ? `${m.text}\n[${m.buttons.map((b) => b.title).join('] [')}]` : `${m.text}\n[${m.rows.map((r) => r.title).join('] [')}]`;

/** Sends bot replies and records them. `customers` are phones whose messages belong in the inbox. */
async function deliver(t: Tenant, channel: ChannelName, outs: Outgoing[], customers: Set<string> = new Set(), by = 'bot') {
  const tpl = TEMPLATES[t.template];
  for (const o of outs) {
    let text = preview(o.message), status: 'sent' | 'failed' = 'sent', error: string | undefined;
    try {
      if (channel === 'wishper') {
        const r = renderText(o.message, tpl);
        text = r.text;
        await kv.set(TK.menu(t.id, o.to), r.menu, 60 * 60 * 24 * 3);
        await sendWishper(o.to, r.text, t.wishperSession || undefined);
      } else {
        await sendMeta(o.to, o.message, t.metaPhoneNumberId || undefined);
      }
      await log(t, { dir: 'out', channel, phone: o.to, text });
    } catch (e) {
      status = 'failed'; error = (e as Error).message;
      await log(t, { dir: 'error', channel, phone: o.to, text: error });
    }
    if (customers.has(o.to)) await addMessage(t.id, o.to, { at: new Date().toISOString(), dir: 'out', by, text, status, error }).catch(() => {});
  }
}

const appUrl = (path = '') => `${(process.env.NEXT_PUBLIC_SITE_URL || 'https://picassist.vercel.app').replace(/\/$/, '')}/app${path}`;

/** Keeps an ordering shop's leads in step with its orders. */
function syncOrderLeads(crm: CrmData, bot: BotData, phones: Iterable<string>) {
  for (const phone of new Set(phones)) {
    const orders = Object.values(bot.orders).filter((o) => o.phone === phone);
    for (const o of orders) {
      let lead: Lead | undefined = Object.values(crm.leads).find((l) => l.orderCodes.includes(o.code));
      if (!lead) {
        if (['delivered', 'collected', 'completed', 'cancelled'].includes(o.status) && !crm.contacts[phone]) continue; // old history
        ensureContact(crm, phone, { name: o.customerName });
        lead = leadFor(crm, phone);
        lead.orderCodes.push(o.code);
        lead.interest = lead.interest || o.serviceName;
        if (!lead.name) lead.name = o.customerName;
        addEvent(lead, 'bot', 'order', { note: `#${o.code} placed` });
      }
      if (o.amount && !lead.value) lead.value = o.amount;
      if (o.status === 'cancelled') { if (setStage(lead, 'lost', 'bot', { force: true, note: `#${o.code} cancelled` })) lead.lostReason = 'Order cancelled'; }
      else if (['delivered', 'collected', 'completed'].includes(o.status)) setStage(lead, 'attended', 'bot', { force: true, note: `#${o.code} ${o.status}` });
      else setStage(lead, 'booked', 'bot', { note: `#${o.code}` });
    }
  }
}

/**
 * Runs one incoming WhatsApp message through the bot and sends the replies.
 * `routeKey` is the Wishper session code or the Meta phone number id that received it.
 * `msg` is raw typed text for Wishper (mapped onto the last menu), or an engine message for Meta.
 */
export async function handleInbound(source: ChannelName, routeKey: string | undefined, fromRaw: string, msg: string | InMessage, messageId?: string, meta: { adRef?: string } = {}) {
  const from = normalizePhone(fromRaw);
  if (!from) return { ok: false, reason: 'no sender' };
  if (messageId && !(await kv.claim(seenKey(messageId), 2 * 24 * 3600 * 1000))) return { ok: true, duplicate: true };

  const t = await routeTenant(source, routeKey);
  const prevText = typeof msg === 'string' ? msg : msg.type === 'text' ? msg.text : msg.type === 'button' ? `[${msg.title || msg.id}]` : '[location]';
  if (!t) {
    await log(null, { dir: 'error', channel: source, phone: from, text: `No tenant for ${source} ${routeKey ? `"${routeKey}"` : '(no session given)'}: ${prevText}` });
    return { ok: true, ignored: 'no tenant' };
  }
  const p = await getPlatform();
  const channel = effectiveChannel(t, p);
  if (t.status === 'suspended') {
    await log(t, { dir: 'error', channel: source, phone: from, text: `Ignored (tenant suspended): ${prevText}` });
    return { ok: true, ignored: 'suspended' };
  }
  if (source !== channel) {
    await log(t, { dir: 'error', channel: source, phone: from, text: `Ignored: this shop's channel is ${channel}` });
    return { ok: true, ignored: 'inactive channel' };
  }
  if (!channelReady(channel)) {
    await log(t, { dir: 'error', channel, phone: from, text: `Cannot reply: ${channel} keys are not set on Vercel` });
  }

  const input: InMessage = typeof msg === 'string' ? parseReply(msg, await kv.get<Menu>(TK.menu(t.id, from))) : msg;
  const inText = input.type === 'text' ? input.text : input.type === 'button' ? `[${input.title || input.id}]` : `[location${input.address ? `: ${input.address}` : ''}]`;
  await log(t, { dir: 'in', channel: source, phone: from, text: inText });

  const auto = automationOf(t);
  const appointment = Boolean(PRESETS[t.template]);
  let outs: Outgoing[] = [];
  let newOrders = 0;
  const customers = new Set<string>([from]);
  let by = 'bot';

  try {
    await withTenantLock(t.id, async () => {
      const now = Date.now();
      const [crm, jobs, data] = await Promise.all([loadCrm(t.id), loadJobs(t.id), getTenantData(t)]);
      const staffPhones = new Set([...(data.settings.ownerPhones || []), ...(data.settings.riderPhones || [])]);

      if (!staffPhones.has(from)) {
        const ct = ensureContact(crm, from, { source: meta.adRef ? 'ad' : 'whatsapp', adRef: meta.adRef || null });
        noteMessage(crm, from, 'in', inText);
        await addMessage(t.id, from, { at: new Date().toISOString(), dir: 'in', by: 'customer', text: inText });
        onCustomerMessage(jobs, from);
        const txt = input.type === 'text' ? input.text : '';

        if (STOP.test(txt)) {
          optOut(crm, from, 'customer');
          stopAll(jobs, from, 'customer opted out');
          outs = [{ to: from, message: { type: 'text', text: `You won’t get reminders or follow-ups from *${data.settings.name}* anymore. Reply *START* to turn them back on. You can still message us anytime.` } }];
          by = 'system';
          noteMessage(crm, from, 'out', outs[0].message.type === 'text' ? outs[0].message.text : '');
          await Promise.all([saveCrm(t.id, crm), saveJobs(t.id, jobs)]);
          return;
        }
        if (START.test(txt) && !ct.consent.optIn) {
          optIn(crm, from, 'customer', 'replied START');
          outs = [{ to: from, message: { type: 'text', text: `Welcome back! ✅ Reminders from *${data.settings.name}* are on again. Reply *Hi* to see the menu.` } }];
          by = 'system';
          await Promise.all([saveCrm(t.id, crm), saveJobs(t.id, jobs)]);
          return;
        }

        const conv = ensureConv(crm, from);
        const lead = leadFor(crm, from);
        if (conv.owner === 'human') {
          // a person is handling this chat: the bot stays quiet
          await Promise.all([saveCrm(t.id, crm), saveJobs(t.id, jobs)]);
          return;
        }

        let handoff: string | null = null;
        if (!appointment && HUMAN.test(txt)) {
          handoff = 'Customer asked for a person';
          outs = [{ to: from, message: { type: 'text', text: '👩‍💼 I’ve asked our team to reply to you here. They usually respond quickly during working hours.' } }];
        } else if (appointment) {
          const book = await loadBook(t.id, t.template);
          cleanupHolds(book, now);
          const res = new ApptBot({
            preset: PRESETS[t.template], book, crm, contact: ct, lead, now, shopName: data.settings.name || t.businessName,
            address: data.settings.address || '', mapsUrl: data.settings.mapsUrl || '', ownerPhones: [...(data.settings.ownerPhones || [])],
          }).handle(input);
          outs = [...res.replies.map((m) => ({ to: from, message: m })), ...res.notify];
          handoff = res.handoff;
          for (const ev of res.events) onAppointmentChange(jobs, ev.appt, auto, now);
          if (ct.flow && ct.flow.state !== 'idle' && !handoff) planNudge(jobs, from, auto, now);
          await saveBook(t.id, book);
        } else {
          const before = Object.keys(data.orders).length;
          const store = new MemoryStore(data);
          outs = new BotEngine(store, TEMPLATES[t.template] || TEMPLATES.laundry, new Date(now)).handle(from, input);
          newOrders = Object.keys(store.data.orders).length - before;
          const cust = store.data.customers[from];
          if (cust?.name && !ct.name) { ct.name = cust.name; if (!lead.name) lead.name = cust.name; }
          syncOrderLeads(crm, store.data, [from]);
          if (cust && !['idle', 'new'].includes(cust.state)) planNudge(jobs, from, auto, now);
          for (const o of outs) if (o.to !== from) customers.add(o.to);
          await saveTenantData(t, store.data);
        }
        if (lead.stage === 'new' && outs.length) setStage(lead, 'engaged', 'bot');
        if (handoff) {
          takeOver(crm, from, 'bot', handoff);
          if (auto.handoffAlert) {
            for (const op of data.settings.ownerPhones || []) if (op !== from) outs.push({ to: op, message: { type: 'text', text: `🙋 ${ct.name || 'A customer'} (+${from}) wants to talk to a person.\nReason: ${handoff}\nReply from the inbox: ${appUrl(`/inbox?c=${from}`)}` } });
          }
        }
        for (const o of outs) if (o.to === from) noteMessage(crm, from, 'out', preview(o.message));
        for (const s of staffPhones) customers.delete(s);
        await Promise.all([saveCrm(t.id, crm), saveJobs(t.id, jobs)]);
        return;
      }

      // owner / staff number writing to the bot
      customers.delete(from);
      if (appointment) {
        outs = [{ to: from, message: { type: 'text', text: `Hi! This number is set up as staff for *${data.settings.name}*. Manage bookings, leads and chats in the PicAssist app: ${appUrl()}` } }];
      } else {
        const store = new MemoryStore(data);
        outs = new BotEngine(store, TEMPLATES[t.template] || TEMPLATES.laundry, new Date(now)).handle(from, input);
        for (const o of outs) if (!staffPhones.has(o.to)) customers.add(o.to);
        syncOrderLeads(crm, store.data, outs.map((o) => o.to).filter((x) => !staffPhones.has(x)));
        for (const o of outs) if (crm.contacts[o.to]) noteMessage(crm, o.to, 'out', preview(o.message));
        await saveTenantData(t, store.data);
        await saveCrm(t.id, crm);
      }
    });
  } catch (e) {
    if (e instanceof BusyError) {
      outs = [{ to: from, message: { type: 'text', text: 'Sorry, we’re a little busy right now. Please send your message again in a moment. 🙏' } }];
    } else throw e;
  }

  for (let i = 0; i < newOrders; i++) await bump('orders', t.id);
  await touchTenant(t.id);
  await deliver(t, channel, outs, customers, by);
  tickAll().catch(() => {}); // opportunistic: send any due reminders
  return { ok: true, tenant: t.id, replies: outs.length };
}

/** Sends a plain message from the admin to check a tenant's channel works. */
export async function sendTest(t: Tenant, to: string, text: string) {
  const p = await getPlatform();
  await deliver(t, effectiveChannel(t, p), [{ to: normalizePhone(to), message: { type: 'text', text } }]);
}

export class WindowError extends Error { status = 422; code = 'window'; }

/**
 * A staff reply from the inbox. Taking part in the chat makes that person its owner (the bot pauses).
 * On Meta, free text is allowed only within 24 h of the customer's last message; outside it, `template: true`
 * sends the approved template instead.
 */
export async function staffReply(t: Tenant, phoneRaw: string, text: string, user: string, opts: { template?: boolean } = {}) {
  const phone = normalizePhone(phoneRaw);
  const p = await getPlatform();
  const channel = effectiveChannel(t, p);
  const auto = automationOf(t);
  const body = text.trim().slice(0, 4000);
  if (!body) throw Object.assign(new Error('Type a message first'), { status: 422 });
  let shopName = t.businessName;
  await withTenantLock(t.id, async () => {
    const crm = await loadCrm(t.id);
    const data = await getTenantData(t);
    shopName = data.settings.name || t.businessName;
    const ct = ensureContact(crm, phone, { source: 'manual' });
    if (channel === 'meta' && !opts.template) {
      const inWindow = ct.lastInboundAt && Date.now() - Date.parse(ct.lastInboundAt) < 24 * 3600000;
      if (!inWindow) throw new WindowError('More than 24 hours since this customer last wrote. WhatsApp only allows an approved template now.');
    }
    const cv = ensureConv(crm, phone);
    if (cv.owner !== 'human' || cv.ownerUser !== user) takeOver(crm, phone, user, cv.owner === 'human' ? `Reassigned to ${user}` : 'Staff replied');
    cv.unread = 0;
    noteMessage(crm, phone, 'out', body);
    await saveCrm(t.id, crm);
  });
  let status: 'sent' | 'failed' = 'sent', error: string | undefined;
  try {
    if (channel === 'wishper') await sendWishper(phone, body, t.wishperSession || undefined);
    else if (opts.template) await sendMetaTemplate(phone, auto.metaTemplate, auto.metaTemplateLang, [shopName, body], t.metaPhoneNumberId || undefined);
    else await sendMeta(phone, { type: 'text', text: body }, t.metaPhoneNumberId || undefined);
    await log(t, { dir: 'out', channel, phone, text: body });
  } catch (e) {
    status = 'failed'; error = (e as Error).message;
    await log(t, { dir: 'error', channel, phone, text: error });
  }
  await addMessage(t.id, phone, { at: new Date().toISOString(), dir: 'out', by: `staff:${user}`, text: body, status, error });
  return { status, error };
}
