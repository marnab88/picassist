/**
 * Live WhatsApp runtime on Vercel, for many tenants. An incoming message is matched to its tenant (by Wishper
 * session code or Meta phone number id), run through the same bot engine as the simulator, and the replies go out
 * through that tenant's channel. State lives in Redis.
 */
import { BotEngine, normalizePhone } from '../bot/engine';
import { MemoryStore, TEMPLATES } from '../bot/store';
import type { InMessage, Outgoing } from '../bot/types';
import { kv } from './kv';
import { channelReady, sendMeta, sendWishper, type ChannelName } from './channels';
import { parseReply, renderText, type Menu } from './textmode';
import { TK, effectiveChannel, getPlatform, getTenantData, routeTenant, saveTenantData, touchTenant, type Tenant } from './tenants';
import { bookingFailedReplies, cancelFailedReplies, conversationStateOnly, isLaundryMate, loadSession, pushChanges, rewriteCodes, statusUpdateFor, type LmSession, type StatusPush } from './laundrymate';
import { bump } from './stats';

export type LogEntry = { at: string; dir: 'in' | 'out' | 'error'; channel: ChannelName; phone: string; text: string; tenant?: string; tenantName?: string };

const seenKey = (id: string) => `pa:seen:${id}`;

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

async function withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const until = Date.now() + 8000;
  while (!(await kv.claim(TK.lock(id), 20000))) {
    if (Date.now() > until) break; // a stuck lock expires on its own; better to answer than to drop the message
    await new Promise((r) => setTimeout(r, 250));
  }
  try { return await fn(); } finally { await kv.del(TK.lock(id)).catch(() => {}); }
}

async function deliver(t: Tenant, channel: ChannelName, outs: Outgoing[]) {
  const tpl = TEMPLATES[t.template];
  for (const o of outs) {
    try {
      if (channel === 'wishper') {
        const { text, menu } = renderText(o.message, tpl);
        await kv.set(TK.menu(t.id, o.to), menu, 60 * 60 * 24 * 3);
        await sendWishper(o.to, text, t.wishperSession || undefined);
        await log(t, { dir: 'out', channel, phone: o.to, text });
      } else {
        await sendMeta(o.to, o.message, t.metaPhoneNumberId || undefined);
        await log(t, { dir: 'out', channel, phone: o.to, text: o.message.text });
      }
    } catch (e) {
      await log(t, { dir: 'error', channel, phone: o.to, text: (e as Error).message });
    }
  }
}

/**
 * Runs one incoming WhatsApp message through the bot and sends the replies.
 * `routeKey` is the Wishper session code or the Meta phone number id that received it.
 * `msg` is raw typed text for Wishper (mapped onto the last menu), or an engine message for Meta.
 */
export async function handleInbound(source: ChannelName, routeKey: string | undefined, fromRaw: string, msg: string | InMessage, messageId?: string) {
  const from = normalizePhone(fromRaw);
  if (!from) return { ok: false, reason: 'no sender' };
  if (messageId && !(await kv.claim(seenKey(messageId), 2 * 24 * 3600 * 1000))) return { ok: true, duplicate: true };

  const t = await routeTenant(source, routeKey);
  const preview = typeof msg === 'string' ? msg : msg.type === 'text' ? msg.text : msg.type === 'button' ? `[${msg.title || msg.id}]` : '[location]';
  if (!t) {
    await log(null, { dir: 'error', channel: source, phone: from, text: `No tenant for ${source} ${routeKey ? `"${routeKey}"` : '(no session given)'}: ${preview}` });
    return { ok: true, ignored: 'no tenant' };
  }
  const p = await getPlatform();
  const channel = effectiveChannel(t, p);
  if (t.status === 'suspended') {
    await log(t, { dir: 'error', channel: source, phone: from, text: `Ignored (tenant suspended): ${preview}` });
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
  await log(t, { dir: 'in', channel: source, phone: from, text: input.type === 'text' ? input.text : input.type === 'button' ? `[${input.title || input.id}]` : '[location]' });

  const { outs, newOrders } = await withLock(t.id, async () => {
    const kept = await getTenantData(t);

    /*
     * A LaundryMate shop's services, prices and orders come from LaundryMate;
     * only the conversation state is ours. Everything below this point is the
     * same for both kinds of shop — the engine cannot tell the difference,
     * which is the whole point of loading a snapshot before it runs.
     */
    const linked = isLaundryMate(t);
    let session: LmSession = { data: kept, serviceIds: {} };

    if (linked) {
      try {
        session = await loadSession(t, from, kept);
      } catch (e) {
        /*
         * LaundryMate is down or unreachable. Answering from a stale copy
         * would mean quoting prices the shop may have changed and promising
         * bookings that will never arrive, so the bot says nothing rather
         * than something wrong, and the shop sees why in its log.
         */
        await log(t, { dir: 'error', channel: source, phone: from, text: `LaundryMate unreachable: ${(e as Error).message}` });

        return { outs: [] as Outgoing[], newOrders: 0 };
      }
    }

    const before = structuredClone(session.data);
    const store = new MemoryStore(session.data);
    const res = new BotEngine(store, TEMPLATES[t.template] || TEMPLATES.laundry, new Date()).handle(from, input);

    if (!linked) {
      await saveTenantData(t, store.data);

      return { outs: res, newOrders: Object.keys(store.data.orders).length - Object.keys(before.orders).length };
    }

    /*
     * Pushed before the replies go out, deliberately. The engine named the
     * order itself and has already written that name into the message it
     * wants sent; LaundryMate decides the real number, and the swap has to
     * happen while the words are still in hand.
     */
    const push = await pushChanges(t, from, before, store.data, session.serviceIds);

    for (const f of push.failed) {
      await log(t, { dir: 'error', channel: source, phone: from, text: `LaundryMate refused ${f.code} (${f.kind}): ${f.reason}` });
    }

    const refusedCancel = push.failed.find((f) => f.kind === 'cancel');

    if (refusedCancel) {
      // The order is still going ahead, whatever the engine just said.
      await saveTenantData(t, conversationStateOnly(store.data));

      return { outs: cancelFailedReplies(from, refusedCancel.code, store.data.settings), newOrders: 0 };
    }

    const lost = push.failed.filter((f) => f.kind === 'place');

    if (lost.length > 0) {
      /*
       * The order the customer has just been congratulated on does not exist.
       * The confirmation is dropped rather than sent, and the shop is told.
       */
      await saveTenantData(t, conversationStateOnly(store.data));

      return {
        outs: bookingFailedReplies(from, store.data.settings, lost.map((f) => f.reason)),
        newOrders: 0,
      };
    }

    rewriteCodes(res, store.data, push.codeMap);
    await saveTenantData(t, conversationStateOnly(store.data));

    return { outs: res, newOrders: push.placed };
  });
  for (let i = 0; i < newOrders; i++) await bump('orders', t.id);
  await touchTenant(t.id);

  await deliver(t, channel, outs);
  return { ok: true, tenant: t.id, replies: outs.length };
}

/**
 * Tells a customer that the shop has moved their order along.
 *
 * The bot cannot notice this by itself: it only runs when somebody writes to
 * it, and "your clothes are ready" is the message nobody is around to ask for.
 * So LaundryMate reports the step and this turns it into the sentence.
 *
 * Deduplicated on the step rather than on the delivery, because LaundryMate
 * retries a push whose answer went missing — and a customer told twice that
 * their order is ready starts to wonder whether either message was real.
 */
export async function deliverStatusPush(t: Tenant, push: StatusPush): Promise<{ sent: boolean; reason?: string }> {
  const once = `pa:t:${t.id}:push:${push.order.code}:${push.status}`;

  if (!(await kv.claim(once, 7 * 24 * 3600 * 1000))) {
    return { sent: false, reason: 'already sent' };
  }

  const tpl = TEMPLATES[t.template] || TEMPLATES.laundry;
  const outs = statusUpdateFor(push, tpl, t);

  if (outs.length === 0) {
    // The template has no sentence for this step, which is how it says the
    // step is not worth a message.
    return { sent: false, reason: 'nothing to say' };
  }

  const p = await getPlatform();
  const channel = effectiveChannel(t, p);

  if (t.status === 'suspended') return { sent: false, reason: 'suspended' };

  await deliver(t, channel, outs);
  await touchTenant(t.id);

  return { sent: true };
}

/** Sends a plain message from the admin to check a tenant's channel works. */
export async function sendTest(t: Tenant, to: string, text: string) {
  const p = await getPlatform();
  await deliver(t, effectiveChannel(t, p), [{ to: normalizePhone(to), message: { type: 'text', text } }]);
}
