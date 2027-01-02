/**
 * Tenants: each business using PicAssist, with its own WhatsApp connection, shop settings, customers and orders.
 * Stored in Redis: an index of tenant records plus one data blob per tenant (the bot engine's BotData).
 */
import { normalizePhone } from '../bot/engine';
import { TEMPLATES, demoData, type BotData } from '../bot/store';
import type { ShopSettings } from '../bot/types';
import { kv } from './kv';
import type { ChannelName } from './channels';
import { PRESETS } from './presets';
import { DEFAULT_AUTOMATION, cleanAutomation, type Automation } from './crm';

export const isTemplate = (k: string) => Boolean(TEMPLATES[k] || PRESETS[k]);

export type TenantStatus = 'trial' | 'active' | 'suspended';
export type Plan = 'starter' | 'growth' | 'pro';
export type TenantChannel = 'default' | ChannelName;

export const PLANS: Record<Plan, { name: string; price: number }> = {
  starter: { name: 'Starter', price: 1299 },
  growth: { name: 'Growth', price: 3499 },
  pro: { name: 'Pro', price: 8999 },
};

export type ShopFields = Partial<Pick<ShopSettings,
  'name' | 'address' | 'mapsUrl' | 'hours' | 'upiId' | 'reviewUrl' | 'ownerPhones' | 'riderPhones' | 'pickupSlots' | 'closedDays' | 'pickupEnabled' | 'storeEnabled'>>;

export type Tenant = {
  id: string;
  businessName: string;
  template: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  city: string;
  gstin: string;
  plan: Plan;
  status: TenantStatus;
  trialEndsAt: string | null;
  paidUntil: string | null;
  channel: TenantChannel;
  whatsappNumber: string;       // the shop's bot number, for display
  wishperSession: string;       // Wishper session code that receives this shop's messages
  metaPhoneNumberId: string;    // Meta Cloud API phone number id

  /*
   * A shop whose services, prices and orders live in LaundryMate rather than
   * here. Both set means the bot reads and writes that instead of its own
   * store; either one empty means this is an ordinary PicAssist shop.
   *
   * The token is a shop-scoped secret issued by LaundryMate. It is never sent
   * to the browser: the admin screens show whether a shop is linked, not what
   * it is linked with.
   */
  laundrymateUrl: string;
  laundrymateToken: string;

  /*
   * Proves a status push really came from LaundryMate. Without it the bot
   * would take "your order is ready" from anyone who found the URL, and a
   * customer would walk to the shop for a bag that is still in the machine.
   */
  laundrymateCallbackSecret: string;

  shop: ShopFields;
  notes: string;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string | null;
  automation?: Automation;
  origin?: 'admin' | 'signup' | 'laundrymate';  // 'signup' = created by the business itself on /app/signup; 'laundrymate' = created for a LaundryMate shop

  /**
   * The shop's id in LaundryMate, when it was created from there.
   *
   * Kept so the same shop provisioned twice — a retry, a replayed job —
   * finds itself rather than appearing again under a near-identical name.
   */
  laundrymateTenantId: string;
};

export type Platform = { defaultChannel: ChannelName; updatedAt: string };

export const TK = {
  index: 'pa:tenants',
  platform: 'pa:platform',
  data: (id: string) => `pa:t:${id}:data`,
  log: (id: string) => `pa:t:${id}:log`,
  menu: (id: string, phone: string) => `pa:t:${id}:menu:${phone}`,
  lock: (id: string) => `pa:t:${id}:lock`,
  globalLog: 'pa:log:all',
};

export async function getPlatform(): Promise<Platform> {
  const p = await kv.get<Platform>(TK.platform);
  return { defaultChannel: process.env.WHATSAPP_CHANNEL === 'meta' ? 'meta' : 'wishper', updatedAt: '', ...(p || {}) };
}
export async function savePlatform(p: Partial<Platform>) {
  const cur = await getPlatform();
  const next = { ...cur, ...p, updatedAt: new Date().toISOString() };
  await kv.set(TK.platform, next);
  return next;
}

export function effectiveChannel(t: Tenant, p: Platform): ChannelName {
  return t.channel === 'default' ? p.defaultChannel : t.channel;
}

/** Moves the single-shop pilot (pa:config / pa:data) into the first tenant, once. */
async function migrateLegacy(index: Record<string, Tenant>) {
  const cfg = await kv.get<{ channel: ChannelName; template: string; shop: ShopFields; updatedAt: string }>('pa:config');
  if (!cfg) return index;
  const now = new Date().toISOString();
  const id = 'pic-laundry';
  const t: Tenant = {
    ...blankTenant(),
    id,
    businessName: cfg.shop?.name || 'Pilot shop',
    template: TEMPLATES[cfg.template] ? cfg.template : 'laundry',
    status: 'active',
    trialEndsAt: null,
    channel: 'default',
    whatsappNumber: '',
    wishperSession: process.env.WISHPER_SESSION || '',
    shop: cfg.shop || {},
    createdAt: cfg.updatedAt || now,
    updatedAt: now,
  };
  const data = await kv.get<BotData>('pa:data');
  if (data) await kv.set(TK.data(id), data);
  const oldLog = await kv.list<unknown>('pa:log', 200);
  for (const e of oldLog.reverse()) await kv.push(TK.log(id), e, 300);
  await savePlatform({ defaultChannel: cfg.channel || 'wishper' });
  index[id] = t;
  await kv.set(TK.index, index);
  await kv.del('pa:config');
  return index;
}

let migrated = false;
export async function listTenantsMap(): Promise<Record<string, Tenant>> {
  let idx = (await kv.get<Record<string, Tenant>>(TK.index)) || {};
  if (!migrated && Object.keys(idx).length === 0) { idx = await migrateLegacy(idx); migrated = true; }
  const ids = Object.keys(idx);
  const last = await kv.mgetRaw(ids.map((i) => `pa:t:${i}:active`));
  ids.forEach((i, n) => { if (last[n]) idx[i].lastActivityAt = JSON.parse(last[n] as string); });
  return idx;
}
export async function listTenants(): Promise<Tenant[]> {
  return Object.values(await listTenantsMap()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}
export async function getTenant(id: string): Promise<Tenant | null> {
  return (await listTenantsMap())[id] || null;
}

export function blankTenant(): Tenant {
  const now = new Date();
  return {
    id: '', businessName: '', template: 'laundry', ownerName: '', ownerEmail: '', ownerPhone: '', city: '', gstin: '',
    plan: 'starter', status: 'trial', trialEndsAt: new Date(now.getTime() + 14 * 864e5).toISOString(), paidUntil: null,
    channel: 'default', whatsappNumber: '', wishperSession: '', metaPhoneNumberId: '',
    laundrymateUrl: '', laundrymateToken: '', laundrymateCallbackSecret: '', laundrymateTenantId: '', shop: {}, notes: '',
    createdAt: now.toISOString(), updatedAt: now.toISOString(), lastActivityAt: null,
  };
}

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'shop';

/** Only these fields can be set from the admin. */
export function cleanTenantInput(input: Record<string, unknown>): Partial<Tenant> {
  const out: Partial<Tenant> = {};
  const str = (k: keyof Tenant, max = 200) => { if (typeof input[k] === 'string') (out as Record<string, unknown>)[k] = (input[k] as string).trim().slice(0, max); };
  (['businessName', 'ownerName', 'ownerEmail', 'city', 'gstin', 'wishperSession', 'metaPhoneNumberId', 'laundrymateToken', 'laundrymateCallbackSecret', 'laundrymateTenantId'] as const).forEach((k) => str(k));

  /*
   * Trailing slash removed so the base can be joined without doubling it,
   * and only http(s) accepted: this string is fetched server-side with a
   * shop's token attached, so it decides where that secret is sent.
   */
  if (typeof input.laundrymateUrl === 'string') {
    const raw = input.laundrymateUrl.trim().replace(/\/+$/, '');
    out.laundrymateUrl = /^https?:\/\//.test(raw) ? raw.slice(0, 200) : '';
  }
  str('notes', 4000);
  if (typeof input.ownerPhone === 'string') out.ownerPhone = normalizePhone(input.ownerPhone);
  if (typeof input.whatsappNumber === 'string') out.whatsappNumber = normalizePhone(input.whatsappNumber);
  if (typeof input.template === 'string' && isTemplate(input.template)) out.template = input.template;
  if (input.automation && typeof input.automation === 'object') out.automation = cleanAutomation(input.automation as Record<string, unknown>, DEFAULT_AUTOMATION);
  if (typeof input.plan === 'string' && input.plan in PLANS) out.plan = input.plan as Plan;
  if (input.status === 'trial' || input.status === 'active' || input.status === 'suspended') out.status = input.status;
  if (input.channel === 'default' || input.channel === 'wishper' || input.channel === 'meta') out.channel = input.channel;
  for (const k of ['trialEndsAt', 'paidUntil'] as const) {
    if (input[k] === null || input[k] === '') out[k] = null;
    else if (typeof input[k] === 'string' && !Number.isNaN(Date.parse(input[k] as string))) out[k] = new Date(input[k] as string).toISOString();
  }
  if (input.shop && typeof input.shop === 'object') {
    const s = input.shop as Record<string, unknown>;
    const shop: ShopFields = {};
    for (const k of ['name', 'address', 'mapsUrl', 'hours', 'upiId', 'reviewUrl'] as const) if (typeof s[k] === 'string') shop[k] = (s[k] as string).trim().slice(0, 300);
    for (const k of ['ownerPhones', 'riderPhones'] as const) if (Array.isArray(s[k])) shop[k] = (s[k] as unknown[]).map((p) => normalizePhone(String(p))).filter(Boolean).slice(0, 10);
    if (Array.isArray(s.pickupSlots)) shop.pickupSlots = (s.pickupSlots as unknown[]).map(String).filter((x) => /^\d{1,2}:\d{2}-\d{1,2}:\d{2}$/.test(x.trim())).map((x) => x.trim()).slice(0, 12);
    if (Array.isArray(s.closedDays)) shop.closedDays = (s.closedDays as unknown[]).map(Number).filter((n) => n >= 0 && n <= 6);
    for (const k of ['pickupEnabled', 'storeEnabled'] as const) if (typeof s[k] === 'boolean') shop[k] = s[k] as boolean;
    out.shop = shop;
  }
  return out;
}

export function freshData(template: string): BotData {
  const d = demoData(TEMPLATES[template] ? template : 'other');
  return { ...d, customers: {}, orders: {}, threads: {}, seq: 1000, settings: { ...d.settings, ownerPhones: [], riderPhones: [], address: '', mapsUrl: '', upiId: '', reviewUrl: '' } };
}

function applyShop(d: BotData, t: Tenant): BotData {
  const shop: ShopFields = { ...t.shop };
  for (const k of Object.keys(shop) as (keyof ShopFields)[]) if (shop[k] === '' || shop[k] === undefined) delete shop[k];
  if (!shop.name && t.businessName) shop.name = t.businessName;
  if (shop.address && !shop.mapsUrl) shop.mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(shop.address)}`;
  d.settings = { ...d.settings, ...shop, template: t.template };
  return d;
}

export async function getTenantData(t: Tenant): Promise<BotData> {
  const d = (await kv.get<BotData>(TK.data(t.id))) || freshData(t.template);
  return applyShop(d, t);
}
export async function saveTenantData(t: Tenant, d: BotData) {
  d.threads = {};
  await kv.set(TK.data(t.id), applyShop(d, t));
}

export async function createTenant(input: Record<string, unknown>, extra: Pick<Partial<Tenant>, 'origin'> = {}): Promise<Tenant> {
  const idx = await listTenantsMap();
  const fields = cleanTenantInput(input);
  if (!fields.businessName) throw new Error('Business name is required');
  let id = slug(fields.businessName);
  while (idx[id]) id = `${slug(fields.businessName).slice(0, 26)}-${Math.random().toString(36).slice(2, 6)}`;
  const t: Tenant = { ...blankTenant(), ...fields, ...extra, id, shop: { name: fields.businessName, ...(fields.shop || {}) } };
  if (t.status !== 'trial') t.trialEndsAt = null;
  idx[id] = t;
  await kv.set(TK.index, idx);
  await kv.set(TK.data(id), applyShop(freshData(t.template), t));
  return t;
}

/** The shop created for this LaundryMate tenant, if there is one. */
export async function tenantForLaundryMate(laundrymateTenantId: string): Promise<Tenant | null> {
  if (!laundrymateTenantId) return null;

  const all = await listTenants();

  return all.find((t) => t.laundrymateTenantId === laundrymateTenantId) ?? null;
}

export async function updateTenant(id: string, input: Record<string, unknown>): Promise<Tenant> {
  const idx = await listTenantsMap();
  const cur = idx[id];
  if (!cur) throw new Error('Tenant not found');
  const fields = cleanTenantInput(input);
  if (input.automation && typeof input.automation === 'object') fields.automation = cleanAutomation(input.automation as Record<string, unknown>, cur.automation || DEFAULT_AUTOMATION);
  const next: Tenant = { ...cur, ...fields, shop: { ...cur.shop, ...(fields.shop || {}) }, id, updatedAt: new Date().toISOString() };
  idx[id] = next;
  await kv.set(TK.index, idx);
  const d = await getTenantData(cur);
  if (next.template !== cur.template) d.services = freshData(next.template).services;
  await saveTenantData(next, d);
  return next;
}

/** Last-activity time is kept in its own key so busy chats never overwrite admin edits to the tenant record. */
export async function touchTenant(id: string) {
  await kv.set(`pa:t:${id}:active`, new Date().toISOString());
}

export async function deleteTenant(id: string) {
  const idx = await listTenantsMap();
  delete idx[id];
  await kv.set(TK.index, idx);
  await kv.del(TK.data(id));
  await kv.del(TK.log(id));
}

export async function resetTenantData(t: Tenant) {
  await kv.set(TK.data(t.id), applyShop(freshData(t.template), t));
}

export async function saveServices(t: Tenant, services: { code: string; price: number; active?: boolean; name?: string }[]) {
  const d = await getTenantData(t);
  const byCode = new Map(services.map((s) => [s.code, s]));
  d.services = d.services.map((s) => {
    const u = byCode.get(s.code);
    if (!u) return s;
    return { ...s, price: Math.max(0, Math.round(Number(u.price) || 0)), active: u.active !== false, name: (u.name || s.name).slice(0, 60) };
  });
  await saveTenantData(t, d);
  return d.services;
}

/** Finds the tenant an incoming message belongs to. */
export async function routeTenant(channel: ChannelName, key: string | undefined): Promise<Tenant | null> {
  const all = await listTenants(); // suspended shops are still matched, so the message can be logged and skipped
  const p = await getPlatform();
  const keyOf = (t: Tenant) => (channel === 'wishper' ? t.wishperSession : t.metaPhoneNumberId);
  // Self sign-ups only get messages once their own session / number is set, so they never take over the pilot shop's fallback.
  /*
   * A shop that did not come from this admin only gets messages once its own
   * session / number is set. Without that an auto-provisioned LaundryMate
   * shop, created with no number yet, would join the pool that competes for
   * the unrouted fallback and could take the pilot shop's messages.
   */
  const on = all.filter((t) => effectiveChannel(t, p) === channel && (t.origin === 'admin' || !t.origin || keyOf(t)));
  if (key) {
    const hit = all.find((t) => (channel === 'wishper' ? t.wishperSession : t.metaPhoneNumberId) === key);
    if (hit) return hit;
  }
  // One shop on this channel without a session/number set: it gets the message.
  const unkeyed = on.filter((t) => !keyOf(t));
  if (on.length === 1 && unkeyed.length === 1) return on[0];
  return null;
}
