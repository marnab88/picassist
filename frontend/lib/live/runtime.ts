/**
 * Live pilot runtime on Vercel: one shop, state kept in Redis, replies sent through the channel chosen in
 * /superadmin (Wishper now, Meta Cloud API later). The bot logic is the same engine the simulator uses.
 */
import { BotEngine, normalizePhone } from '../bot/engine';
import { MemoryStore, TEMPLATES, demoData, type BotData } from '../bot/store';
import type { InMessage, Outgoing, ShopSettings } from '../bot/types';
import { kv } from './kv';
import { channelReady, sendMeta, sendWishper, type ChannelName } from './channels';
import { parseReply, renderText, type Menu } from './textmode';

export type LiveConfig = {
  channel: ChannelName;
  template: string;
  shop: Partial<Pick<ShopSettings,
    'name' | 'address' | 'mapsUrl' | 'hours' | 'upiId' | 'reviewUrl' | 'ownerPhones' | 'riderPhones' | 'pickupSlots' | 'closedDays' | 'pickupEnabled' | 'storeEnabled'>>;
  updatedAt: string;
};

export type LogEntry = { at: string; dir: 'in' | 'out' | 'error'; channel: ChannelName; phone: string; text: string };

const K = { config: 'pa:config', data: 'pa:data', lock: 'pa:lock', log: 'pa:log', menu: (p: string) => `pa:menu:${p}`, seen: (id: string) => `pa:seen:${id}` };

export const DEFAULT_CONFIG: LiveConfig = {
  channel: process.env.WHATSAPP_CHANNEL === 'meta' ? 'meta' : 'wishper',
  template: 'laundry',
  shop: {},
  updatedAt: '',
};

export async function getConfig(): Promise<LiveConfig> {
  const c = await kv.get<LiveConfig>(K.config);
  return { ...DEFAULT_CONFIG, ...(c || {}), shop: { ...(c?.shop || {}) } };
}

/** A clean shop for the chosen business type: template services, no sample customers or orders. */
export function freshData(template: string): BotData {
  const d = demoData(template);
  return { ...d, customers: {}, orders: {}, threads: {}, seq: 1000, settings: { ...d.settings, ownerPhones: [], riderPhones: [] } };
}

function applyConfig(d: BotData, cfg: LiveConfig): BotData {
  const shop = { ...cfg.shop };
  const clean = (l?: string[]) => (l || []).map((p) => normalizePhone(p)).filter(Boolean);
  if (shop.ownerPhones) shop.ownerPhones = clean(shop.ownerPhones);
  if (shop.riderPhones) shop.riderPhones = clean(shop.riderPhones);
  for (const k of Object.keys(shop) as (keyof typeof shop)[]) if (shop[k] === '' || shop[k] === undefined) delete shop[k];
  d.settings = { ...d.settings, ...shop, template: TEMPLATES[cfg.template] ? cfg.template : d.settings.template };
  return d;
}

export async function getData(cfg?: LiveConfig): Promise<BotData> {
  const c = cfg || (await getConfig());
  const d = (await kv.get<BotData>(K.data)) || freshData(c.template);
  return applyConfig(d, c);
}

export async function saveConfig(next: LiveConfig, opts: { resetServices?: boolean; resetAll?: boolean } = {}) {
  next.updatedAt = new Date().toISOString();
  await kv.set(K.config, next);
  let d = opts.resetAll ? freshData(next.template) : await getData(next);
  if (opts.resetServices && !opts.resetAll) d.services = freshData(next.template).services;
  d = applyConfig(d, next);
  await kv.set(K.data, d);
}

export async function recentLog(n = 60) { return kv.list<LogEntry>(K.log, n); }
const log = (e: Omit<LogEntry, 'at'>) => kv.push(K.log, { ...e, at: new Date().toISOString() }, 200).catch(() => {});

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const until = Date.now() + 8000;
  while (!(await kv.claim(K.lock, 20000))) {
    if (Date.now() > until) break; // a stuck lock expires on its own; better to answer than to drop the message
    await new Promise((r) => setTimeout(r, 250));
  }
  try { return await fn(); } finally { await kv.del(K.lock).catch(() => {}); }
}

async function deliver(channel: ChannelName, outs: Outgoing[], template: string) {
  const tpl = TEMPLATES[template];
  for (const o of outs) {
    try {
      if (channel === 'wishper') {
        const { text, menu } = renderText(o.message, tpl);
        await kv.set(K.menu(o.to), menu, 60 * 60 * 24 * 3);
        await sendWishper(o.to, text);
        await log({ dir: 'out', channel, phone: o.to, text });
      } else {
        await sendMeta(o.to, o.message);
        await log({ dir: 'out', channel, phone: o.to, text: o.message.text });
      }
    } catch (e) {
      await log({ dir: 'error', channel, phone: o.to, text: (e as Error).message });
    }
  }
}

/**
 * Runs one incoming WhatsApp message through the bot and sends the replies.
 * `msg` is the raw typed text for Wishper (mapped onto the last menu), or an engine message for Meta.
 */
export async function handleInbound(source: ChannelName, fromRaw: string, msg: string | InMessage, messageId?: string) {
  const from = normalizePhone(fromRaw);
  if (!from) return { ok: false, reason: 'no sender' };
  if (messageId && !(await kv.claim(K.seen(messageId), 2 * 24 * 3600 * 1000))) return { ok: true, duplicate: true };

  const cfg = await getConfig();
  if (source !== cfg.channel) {
    await log({ dir: 'error', channel: source, phone: from, text: `Ignored: the active channel is ${cfg.channel}` });
    return { ok: true, ignored: 'inactive channel' };
  }
  if (!channelReady(cfg.channel)) {
    await log({ dir: 'error', channel: cfg.channel, phone: from, text: `Cannot reply: ${cfg.channel} keys are not set on Vercel` });
  }

  const input: InMessage = typeof msg === 'string' ? parseReply(msg, await kv.get<Menu>(K.menu(from))) : msg;
  await log({ dir: 'in', channel: source, phone: from, text: input.type === 'text' ? input.text : input.type === 'button' ? `[${input.title || input.id}]` : '[location]' });

  const outs = await withLock(async () => {
    const d = await getData(cfg);
    const store = new MemoryStore(d);
    const res = new BotEngine(store, TEMPLATES[d.settings.template] || TEMPLATES.laundry, new Date()).handle(from, input);
    store.data.threads = {};
    await kv.set(K.data, store.data);
    return res;
  });

  await deliver(cfg.channel, outs, cfg.template);
  return { ok: true, replies: outs.length };
}

/** Sends a plain message from /superadmin to check the channel works. */
export async function sendTest(to: string, text: string) {
  const cfg = await getConfig();
  await deliver(cfg.channel, [{ to: normalizePhone(to), message: { type: 'text', text } }], cfg.template);
}
