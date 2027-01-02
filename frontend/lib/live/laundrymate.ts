/**
 * A shop whose data lives in LaundryMate.
 *
 * PicAssist is the bot: it owns the number, the conversation, the menus and
 * every word the customer reads. What this file changes is where the shop's
 * facts come from. For a linked tenant the services, prices and orders are
 * LaundryMate's, and an order the customer places is a real order on the
 * shop's counter screen rather than a row in PicAssist's own store.
 *
 * The engine is untouched by any of this. It runs synchronously against an
 * in-memory snapshot, as it always has, so the whole integration is: build
 * that snapshot from LaundryMate before the engine runs, and turn whatever
 * the engine changed into LaundryMate API calls after it stops.
 *
 * Two things deliberately stay on this side. Conversation state — which
 * question the customer is on, what they have answered so far — is the bot's
 * own business and would otherwise write to LaundryMate on every "2" anybody
 * types. And LaundryMate issues order numbers, so the code the engine invents
 * mid-conversation is provisional and gets swapped for the real one before
 * any of it reaches the customer.
 */
import { createHmac, timingSafeEqual } from 'crypto';
import { rupees } from '../bot/engine';
import type { BotData } from '../bot/store';
import type { Customer, Order, Outgoing, Service, ShopSettings, Template } from '../bot/types';
import type { Tenant } from './tenants';

/** How long to wait on LaundryMate before giving up on one call. */
const TIMEOUT_MS = 8000;

export type LmService = {
  id: string; code: string; name: string; unit: string; price: number;
  description: string | null; synonyms: string[]; active: boolean;
  /** Counted in pieces rather than weighed, so the bot asks which garments. */
  itemised: boolean;
  /** Garments this service is priced differently for, by garment code. */
  garmentPrices: Record<string, number>;
};

/** A kind of clothing the shop handles. */
export type LmGarment = { id: string; code: string; name: string };

export type LmOrder = {
  code: string; phone: string; customerName: string;
  serviceCode: string; serviceName: string; unit: string; unitPrice: number;
  items: {
    code: string; name: string; unit: string; price: number; qty: number;
    garment?: string | null; garmentCode?: string | null;
  }[];
  fulfilment: 'store' | 'pickup'; address: string | null; slotLabel: string | null;
  status: string; amount: number | null; amountDue: number | null;
  createdAt: string | null; updatedAt: string | null; history: never[];
};

export type LmSnapshot = {
  shop: {
    name: string; address: string; mapsUrl: string | null; hours: string;
    phone: string | null; currency: string;
    ownerPhones: string[]; riderPhones: string[]; bookingEnabled: boolean;
  };
  services: LmService[];
  garments: LmGarment[];

  /** Whether `orders` is the shop's open work or this one caller's own. */
  staff: boolean;
  customer: { phone: string; name: string | null; address: string | null; lat: number | null; lng: number | null } | null;
  orders: LmOrder[];
};

/**
 * Was this refusal somebody's decision rather than a fault?
 *
 * A shop switched off by support, or a business account suspended, is
 * working exactly as intended. Logging it beside genuine outages sends
 * whoever reads that feed looking for a broken connection that is fine.
 */
export function switchedOff(e: unknown): string | null {
  const code = (e as { code?: string } | null)?.code;

  if (code === 'chatbot_disabled') return 'switched off by support';
  if (code === 'tenant_suspended') return 'the business account is suspended';

  return null;
}

/** A shop is LaundryMate-backed once it has somewhere to ask and something to ask with. */
export function isLaundryMate(t: Tenant): boolean {
  return Boolean(t.laundrymateUrl && t.laundrymateToken);
}

class LaundryMateError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'LaundryMateError';
    this.code = code;
    this.status = status;
  }
}

async function call<T>(t: Tenant, method: string, path: string, body?: unknown, query?: Record<string, string>): Promise<T> {
  const url = new URL(`${t.laundrymateUrl}/api/v1/bot/${path}`);
  for (const [k, v] of Object.entries(query || {})) url.searchParams.set(k, v);

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${t.laundrymateToken}`,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  });

  const text = await res.text();
  let parsed: unknown = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { /* not JSON: handled below */ }

  if (!res.ok) {
    const p = parsed as { message?: string; code?: string } | null;
    throw new LaundryMateError(p?.message || `LaundryMate answered ${res.status}`, p?.code || 'http_error', res.status);
  }

  return (parsed as { data: T }).data;
}

export async function fetchSnapshot(t: Tenant, phone: string): Promise<LmSnapshot> {
  return call<LmSnapshot>(t, 'GET', 'snapshot', undefined, { phone });
}

/**
 * LaundryMate's facts plus the bot's own memory of the conversation.
 *
 * `kept` is what PicAssist has stored for this shop: where each customer is
 * in their conversation, and the counter the provisional order codes come
 * from. Everything a customer can see about the shop comes from LaundryMate.
 */
export function toBotData(snap: LmSnapshot, kept: BotData, phone: string): BotData {
  const services: Service[] = snap.services.map((s) => ({
    code: s.code,
    name: s.name,
    unit: s.unit.toLowerCase(),
    price: s.price,
    ...(s.description ? { description: s.description } : {}),
    ...(s.synonyms.length ? { synonyms: s.synonyms } : {}),
    active: s.active,
    itemised: s.itemised === true,
    ...(s.garmentPrices && Object.keys(s.garmentPrices).length ? { garmentPrices: s.garmentPrices } : {}),
  }));

  const orders: Record<string, Order> = {};
  for (const o of snap.orders) {
    orders[o.code] = {
      code: o.code,
      phone: o.phone,
      customerName: o.customerName,
      serviceCode: o.serviceCode,
      serviceName: o.serviceName,
      unit: o.unit.toLowerCase(),
      unitPrice: o.unitPrice,
      fulfilment: o.fulfilment,
      address: o.address,
      slotLabel: o.slotLabel,
      status: o.status,
      amount: o.amount,
      createdAt: o.createdAt || new Date().toISOString(),
      updatedAt: o.updatedAt || new Date().toISOString(),
      history: [],
      /*
       * Every line, not just baskets of two or more.
       *
       * This used to be `length > 1`, on the grounds that a single line said
       * nothing the order's own summary fields did not. A garment line says
       * plenty: which garment, how many, and at what rate. Leaving it out
       * made "book the same again" re-book two sarees at ₹140 as one
       * unspecified ironing at ₹15.
       */
      ...(o.items.length
        ? {
            items: o.items.map(({ garment, garmentCode, ...i }) => ({
              ...i,
              ...(garment ? { garment } : {}),
              /*
               * Kept so "book the same again" books the same thing: the
               * engine matches a garment back by code, and the garment is
               * what its price depends on.
               */
              ...(garmentCode ? { garmentCode } : {}),
            })),
          }
        : {}),
    };
  }

  /*
   * The customer is both halves at once: LaundryMate knows who they are, and
   * PicAssist knows what it just asked them. Dropping either one would make
   * the bot forget the question it is waiting on, or forget the name it was
   * told last week.
   */
  const remembered = kept.customers[phone];
  const customers: Record<string, Customer> = { ...kept.customers };

  if (snap.customer || remembered) {
    customers[phone] = {
      phone,
      name: snap.customer?.name ?? remembered?.name ?? null,
      address: snap.customer?.address ?? remembered?.address ?? null,
      lat: snap.customer?.lat ?? remembered?.lat ?? null,
      lng: snap.customer?.lng ?? remembered?.lng ?? null,
      state: remembered?.state ?? 'new',
      ctx: remembered?.ctx ?? {},
      /*
       * Only a customer's own order can be their last one. For a staff
       * phone `orders` is the whole shop's, and picking the newest would
       * make `status` report somebody else's laundry.
       */
      lastOrderCode: remembered?.lastOrderCode ?? (snap.staff ? null : snap.orders[0]?.code ?? null),
      createdAt: remembered?.createdAt ?? new Date().toISOString(),
      lastInboundAt: remembered?.lastInboundAt ?? null,
    };
  }

  /*
   * A shop that cannot be booked into — a chain that has not said which
   * branch takes WhatsApp orders — still answers questions and quotes prices.
   * It just stops short of promising a pickup nobody would come for.
   */
  const settings: ShopSettings = {
    ...kept.settings,
    name: snap.shop.name,
    address: snap.shop.address,
    hours: snap.shop.hours,
    ownerPhones: snap.shop.ownerPhones,
    riderPhones: snap.shop.riderPhones,
    ...(snap.shop.mapsUrl ? { mapsUrl: snap.shop.mapsUrl } : {}),
    /*
     * LaundryMate's answer, and only LaundryMate's.
     *
     * This used to be `bookingEnabled && kept.settings.pickupEnabled`, which
     * latched: the derived value is saved back with the conversation, so a
     * shop that could not be booked into once could never be booked into
     * again — the `false` it had written was read as its own preference on
     * the next message, and `true && false` stays false however many branches
     * the shop goes on to open. For a LaundryMate-backed shop, whether it
     * takes bookings is LaundryMate's to say, so it is asked every time.
     */
    pickupEnabled: snap.shop.bookingEnabled,
    storeEnabled: snap.shop.bookingEnabled,
    garments: (snap.garments || []).map((g) => ({ code: g.code, name: g.name })),
  };

  return { ...kept, settings, services, orders, customers };
}

export type PushResult = {
  /** Provisional code the engine invented → the number LaundryMate gave it. */
  codeMap: Record<string, string>;
  placed: number;

  /*
   * A placement that failed matters much more than a cancellation that did:
   * the customer has already been told their order is confirmed, and that
   * has to be taken back before it is sent.
   */
  failed: { code: string; reason: string; kind: 'place' | 'cancel' }[];
};

/**
 * Turn what the engine changed into LaundryMate calls.
 *
 * A diff rather than a save, because LaundryMate is not a place to put a blob:
 * a new order and a cancelled one are different operations with different
 * rules, and it owns both the numbering and the question of whether a change
 * is allowed at all.
 */
export async function pushChanges(
  t: Tenant,
  phone: string,
  before: BotData,
  after: BotData,
  /** Service code as the engine knows it → LaundryMate's own id. */
  serviceIds: Record<string, string>,
  /** Garment code as the engine knows it → LaundryMate's own id. */
  garmentIds: Record<string, string> = {},
): Promise<PushResult> {
  const result: PushResult = { codeMap: {}, placed: 0, failed: [] };

  await pushCustomer(t, phone, before, after);

  for (const [code, order] of Object.entries(after.orders)) {
    const was = before.orders[code];

    if (!was) {
      try {
        const real = await placeOrder(t, order, serviceIds, garmentIds, after.settings);
        result.codeMap[code] = real;
        result.placed += 1;
      } catch (e) {
        result.failed.push({ code, reason: e instanceof Error ? e.message : 'unknown', kind: 'place' });
      }

      continue;
    }

    if (was.status !== 'cancelled' && order.status === 'cancelled') {
      try {
        await call(t, 'POST', `orders/${encodeURIComponent(code)}/cancel`, {
          phone: order.phone,
          reason: 'Cancelled by the customer on WhatsApp',
        });
      } catch (e) {
        result.failed.push({ code, reason: e instanceof Error ? e.message : 'unknown', kind: 'cancel' });
      }
    }
  }

  return result;
}

async function placeOrder(
  t: Tenant,
  order: Order,
  serviceIds: Record<string, string>,
  garmentIds: Record<string, string>,
  settings: ShopSettings,
): Promise<string> {
  /*
   * The basket, line for line.
   *
   * The engine speaks in its own short codes and LaundryMate needs its own
   * ids, so every line is translated here. A line whose service no longer
   * exists is not quietly dropped: the customer was quoted for it and the
   * shop would be short of the work, so the whole booking stops and the bot
   * tells them to ring the shop.
   */
  const lines = (order.items || []).map((i) => {
    const serviceId = serviceIds[i.code];

    if (!serviceId) throw new Error(`no LaundryMate service for code ${i.code}`);

    const garmentId = i.garmentCode ? garmentIds[i.garmentCode] : undefined;
    const weight = /^(kg|kilo|kilogram)/i.test(i.unit);

    return {
      service_id: serviceId,
      ...(garmentId ? { garment_type_id: garmentId } : {}),
      ...(weight ? { weight: i.qty } : { quantity: i.qty }),
    };
  });

  /*
   * An order with no lines is one the engine booked before baskets existed,
   * or one of a template that does not use them. It still has the single
   * service it was booked for, and LaundryMate still accepts that shape.
   */
  /*
   * Bringing the clothes in and getting them back are two decisions.
   *
   * `fulfilment` answers the first; LaundryMate used to infer the second
   * from it, which made a drop-off-then-deliver order impossible to place —
   * the counter saw "customer will collect" and nobody was sent. Both are
   * stated here, so the order records what the customer actually chose.
   * Where to deliver is not sent with the order: the address reaches
   * LaundryMate on the customer, pushed just before this, exactly as a
   * pickup address does.
   */
  const body: Record<string, unknown> = {
    phone: order.phone,
    name: order.customerName,
    fulfilment: order.fulfilment,
    pickup_required: order.fulfilment === 'pickup',
    delivery_required: order.fulfilment === 'pickup' || order.deliver === true,
    ...slotFrom(order.slotLabel, settings.utcOffsetMinutes ?? 330),
  };

  if (lines.length) {
    body.items = lines;
  } else {
    const serviceId = serviceIds[order.serviceCode];

    if (!serviceId) throw new Error(`no LaundryMate service for code ${order.serviceCode}`);

    body.service_id = serviceId;
  }

  const placed = await call<{ code: string }>(t, 'POST', 'orders', body);

  return placed.code;
}

/**
 * The window the customer picked, as two timestamps.
 *
 * The engine keeps a slot as the label it showed and throws away the id that
 * carried the date, so this has to read the label back. That is only safe
 * because the engine wrote it: `Engine.fmtRange` produces "9–11 am" when both
 * ends share a meridiem and "9 am–1 pm" when they do not, always with an en
 * dash, and the day is "Today", "Tomorrow" or "Sat 3 Jan".
 *
 * Times are the shop's, not the server's. Vercel runs in UTC and a laundry in
 * Cuttack does not, so a 9 am pickup parsed without the offset becomes a 2:30
 * pm pickup and a rider is sent after lunch.
 *
 * Anything this cannot read becomes no window rather than a guessed one — the
 * order still reaches the counter, and the shop rings to arrange a time. A
 * wrong time is worse than an absent one.
 */
export function slotFrom(label: string | null, utcOffsetMinutes: number): { slot_start?: string; slot_end?: string } {
  if (!label) return {};

  // "As soon as possible" / "Next available time": agreed, but not a time.
  const m = label.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[–—-]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (!m) return {};

  const endMeridiem = m[6].toLowerCase();
  const startMeridiem = (m[3] || endMeridiem).toLowerCase();

  const day = dayOf(label, utcOffsetMinutes);
  if (day === null) return {};

  const at = (h: string, min: string | undefined, meridiem: string): string => {
    let hour = Number(h) % 12;
    if (meridiem === 'pm') hour += 12;

    // Build the shop's wall-clock time, then step back to UTC.
    const local = Date.UTC(day.y, day.m, day.d, hour, Number(min || 0));

    return new Date(local - utcOffsetMinutes * 60000).toISOString();
  };

  return {
    slot_start: at(m[1], m[2], startMeridiem),
    slot_end: at(m[4], m[5], endMeridiem),
  };
}

/** Which date the label means, in the shop's own calendar. */
function dayOf(label: string, utcOffsetMinutes: number): { y: number; m: number; d: number } | null {
  const nowLocal = new Date(Date.now() + utcOffsetMinutes * 60000);
  const y = nowLocal.getUTCFullYear();
  const mo = nowLocal.getUTCMonth();
  const dd = nowLocal.getUTCDate();

  if (/^today\b/i.test(label)) return { y, m: mo, d: dd };

  if (/^tomorrow\b/i.test(label)) {
    const t = new Date(Date.UTC(y, mo, dd + 1));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
  }

  // "Sat 3 Jan" — the engine never writes a year, so it is this one or next.
  const named = label.match(/^[A-Za-z]{3}\s+(\d{1,2})\s+([A-Za-z]{3})/);
  if (!named) return null;

  const month = MONTHS.indexOf(named[2].slice(0, 3).toLowerCase());
  if (month < 0) return null;

  const d = Number(named[1]);

  // The engine only offers the next four days, so a month already behind us
  // means it has rolled into next year.
  const year = month < mo - 1 ? y + 1 : y;

  return { y: year, m: month, d };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

async function pushCustomer(t: Tenant, phone: string, before: BotData, after: BotData): Promise<void> {
  const now = after.customers[phone];
  const was = before.customers[phone];

  if (!now) return;

  const changed = !was
    || now.name !== was.name
    || now.address !== was.address
    || now.lat !== was.lat
    || now.lng !== was.lng;

  // Conversation state changing is not news for LaundryMate; a name is.
  if (!changed || (now.name === null && now.address === null)) return;

  try {
    await call(t, 'PATCH', 'customer', {
      phone,
      ...(now.name === null ? {} : { name: now.name }),
      ...(now.address === null ? {} : { address: now.address }),
      ...(now.lat === null || now.lat === undefined ? {} : { lat: now.lat }),
      ...(now.lng === null || now.lng === undefined ? {} : { lng: now.lng }),
    });
  } catch {
    /*
     * A name that failed to save is worth far less than the reply the
     * customer is waiting for. It will be sent again the next time they
     * change anything, and the conversation carries on meanwhile.
     */
  }
}

/** Service code as the engine knows it → LaundryMate's own id. */
export function serviceIds(snap: LmSnapshot): Record<string, string> {
  const map: Record<string, string> = {};
  for (const s of snap.services) map[s.code] = s.id;

  return map;
}

/** Garment code as the engine knows it → LaundryMate's own id. */
export function garmentIds(snap: LmSnapshot): Record<string, string> {
  const map: Record<string, string> = {};
  for (const g of snap.garments || []) map[g.code] = g.id;

  return map;
}

export type LmSession = { data: BotData; serviceIds: Record<string, string>; garmentIds: Record<string, string> };

/**
 * The snapshot the engine will run against, for one inbound message.
 *
 * `kept` is what PicAssist has stored for this shop — the conversation state
 * it must not forget. Everything the customer can see about the shop is
 * replaced with LaundryMate's answer.
 */
export async function loadSession(t: Tenant, phone: string, kept: BotData): Promise<LmSession> {
  const snap = await fetchSnapshot(t, phone);

  return { data: toBotData(snap, kept, phone), serviceIds: serviceIds(snap), garmentIds: garmentIds(snap) };
}

/**
 * What PicAssist keeps for a LaundryMate shop after a message.
 *
 * Conversation state only. The services and orders in the snapshot belong to
 * LaundryMate and are re-read on the next message, so writing them here would
 * mean keeping a second copy that is wrong the moment the counter touches
 * anything — and a customer told the wrong price by a stale cache is worse
 * than one kept waiting for a fresh read.
 */
export function conversationStateOnly(d: BotData): BotData {
  return { ...d, services: [], orders: {}, threads: {} };
}

/**
 * Did a staff member just try to change something the shop owns?
 *
 * The engine was built to be the system of record, so a staff member typing
 * `ready 7` moves the order, bills it and messages the customer, all before
 * anyone could object. Against LaundryMate none of that may stand: the shop
 * moves its own orders on its counter screen, and a status typed into
 * WhatsApp would be a second place the truth lives.
 *
 * Catching it by comparing before and after, rather than by reading the
 * message, is deliberate — there are a dozen ways to phrase `ready`, and
 * only one way for the data to come out different.
 */
export function blockedStaffWrite(before: BotData, after: BotData): { kind: 'status' | 'price'; code: string } | null {
  for (const [code, o] of Object.entries(after.orders)) {
    const was = before.orders[code];

    if (!was) continue;
    if (was.status !== o.status) return { kind: 'status', code };
  }

  for (const svc of after.services) {
    const was = before.services.find((x) => x.code === svc.code);

    if (was && was.price !== svc.price) return { kind: 'price', code: svc.name };
  }

  return null;
}

/**
 * What to tell a staff member whose command could not be carried out.
 *
 * It names the thing they were trying to change and where to go instead,
 * because "not allowed" from a bot that clearly knows the order is worse
 * than no answer at all.
 */
export function staffWriteBlockedReply(
  to: string,
  blocked: { kind: 'status' | 'price'; code: string },
): Outgoing[] {
  const text = blocked.kind === 'status'
    ? `Your orders live in LaundryMate, so I can't move *#${blocked.code}* from here.\n\nMark it there and I'll tell the customer straight away. 👍`
    : `Prices come from LaundryMate, so I can't change *${blocked.code}* from here.\n\nUpdate it in your catalogue there and I'll quote the new price on the next message.`;

  return [{ to, message: { type: 'text', text } }];
}

/**
 * Swap the codes the engine invented for the numbers LaundryMate gave.
 *
 * The engine names an order before it can be told what the order is called:
 * it mints `L7`, says "#L7 is confirmed" and hangs a "Track this order"
 * button off the same string, all synchronously. LaundryMate issues the real
 * number a moment later, while the replies are still in hand and before any
 * of it has been sent — so the swap happens here, once, and the customer only
 * ever sees the number the shop will recognise when they ring about it.
 */
export function rewriteCodes(outs: Outgoing[], data: BotData, codeMap: Record<string, string>): void {
  const pairs = Object.entries(codeMap);
  if (pairs.length === 0) return;

  const swap = (text: string): string => {
    let out = text;
    for (const [provisional, real] of pairs) {
      // Bounded so `L7` cannot match inside `L70`.
      out = out.replace(new RegExp(`${escapeRe(provisional)}(?![0-9A-Za-z])`, 'g'), real);
    }

    return out;
  };

  for (const o of outs) {
    const m = o.message;
    m.text = swap(m.text);

    if (m.type === 'buttons') {
      for (const b of m.buttons) { b.id = swap(b.id); b.title = swap(b.title); }
      if (m.footer) m.footer = swap(m.footer);
    }

    if (m.type === 'list') {
      for (const r of m.rows) {
        r.id = swap(r.id);
        r.title = swap(r.title);
        if (r.description) r.description = swap(r.description);
      }
      if (m.footer) m.footer = swap(m.footer);
    }
  }

  // And what the bot remembers about "your last order".
  for (const c of Object.values(data.customers)) {
    if (c.lastOrderCode && codeMap[c.lastOrderCode]) c.lastOrderCode = codeMap[c.lastOrderCode];
  }
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * What to say instead, when the order did not actually get placed.
 *
 * The engine has already written "✅ your order is confirmed" by the time
 * LaundryMate is asked, and if LaundryMate refuses — the shop is over its
 * plan limit, no branch is set, the service was withdrawn a minute ago — then
 * that message is false. Sending it would have the customer waiting in for a
 * rider who was never told to come.
 *
 * So the replies are thrown away and replaced. The customer is told plainly,
 * once, and the shop is told separately with the reason, because the customer
 * cannot act on "plan limit reached" and the shop can.
 */
export function bookingFailedReplies(phone: string, settings: ShopSettings, reasons: string[]): Outgoing[] {
  const shop = settings.name || 'the shop';

  const outs: Outgoing[] = [{
    to: phone,
    message: {
      type: 'text',
      text: `I am sorry — I could not place that order just now. Nothing has been booked.\n\n`
        + `${shop} has been told and will call you back. You can also ring them directly.`,
    },
  }];

  for (const owner of settings.ownerPhones || []) {
    outs.push({
      to: owner,
      message: {
        type: 'text',
        text: `⚠️ A WhatsApp order from ${phone} could not be saved and the customer has been told to expect a call.\n\n`
          + `Reason: ${reasons.join('; ')}`,
      },
    });
  }

  return outs;
}

/**
 * What to say instead, when the withdrawal did not actually happen.
 *
 * The mirror of {@link bookingFailedReplies}, and for the same reason. The
 * engine checks whether an order looks cancellable before it says so, and its
 * rule agrees with LaundryMate's — but it checks against a snapshot read a
 * moment earlier, and a shop that started washing in between will refuse.
 * "Your order is cancelled 👍" would then leave a customer not collecting a
 * bag the shop is still holding for them.
 */
export function cancelFailedReplies(phone: string, code: string, settings: ShopSettings): Outgoing[] {
  const shop = settings.name || 'the shop';

  return [{
    to: phone,
    message: {
      type: 'text',
      text: `I could not cancel *#${code}* — ${shop} has already started work on it, so it is still going ahead.\n\n`
        + `Please ring the shop if you need to stop it.`,
    },
  }];
}

export type StatusPush = {
  event: string;
  status: string;
  sent_at: string;
  shop: LmSnapshot['shop'];
  order: LmOrder;
  customer: NonNullable<LmSnapshot['customer']>;
};

/**
 * What to say when the shop moves an order.
 *
 * The words come from the same template the bot uses when it moves an order
 * itself, so a shop that presses Ready on its counter screen and a shop that
 * types `ready 7` into WhatsApp send the customer the identical sentence.
 * Reading the template rather than restating it is the point: wording is data
 * here, and a second copy of it would drift within a week.
 *
 * Returns nothing for a step the template has no sentence for, which is how
 * the template says "not worth a message".
 *
 * The shop's name, address and hours come from LaundryMate, which is where
 * the shop maintains them. Its UPI id and review link do not: LaundryMate has
 * no such fields, they are set on the PicAssist side, and a payment line
 * invented from the wrong place is worse than none.
 */
export function statusUpdateFor(push: StatusPush, tpl: Template, t: Tenant): Outgoing[] {
  const { order: o, shop, customer } = push;

  const key = `${push.status}_${o.fulfilment}`;
  const text = tpl.customerUpdates[key] || tpl.customerUpdates[push.status];

  if (!text) return [];

  /*
   * The amount is only mentioned at the steps the template names, because a
   * laundry bills by weight: quoting a figure before the bag is weighed
   * invites an argument the shop will lose.
   */
  const amount = o.amount !== null && tpl.amountOn.includes(push.status)
    ? `\n💰 Amount: ${rupees(o.amount)}${t.shop.upiId ? `\nPay by UPI to *${t.shop.upiId}* or in cash.` : ''}`
    : '';

  const vars: Record<string, string> = {
    code: o.code,
    name: (customer.name || o.customerName || '').split(' ')[0] || 'there',
    shop: shop.name,
    address: shop.address,
    hours: shop.hours,
    slot: o.slotLabel || '',
    amount,
    review: t.shop.reviewUrl ? `\n\n⭐ Happy with our service? Please leave us a review: ${t.shop.reviewUrl}` : '',
  };

  return [{
    to: customer.phone,
    message: { type: 'text', text: text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '') },
  }];
}

/** Did this push really come from the shop's LaundryMate? */
export function pushSignatureValid(t: Tenant, raw: string, signature: string | null): boolean {
  if (!t.laundrymateCallbackSecret || !signature) return false;

  const want = createHmac('sha256', t.laundrymateCallbackSecret).update(raw).digest('hex');
  const a = Buffer.from(want);
  const b = Buffer.from(signature.trim());

  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * A connection key, as a LaundryMate shop's settings screen hands it out.
 *
 * Pairing two systems normally means copying a URL, a token and a secret into
 * three boxes in the right order, and a shop owner will get that wrong. One
 * key carries the first two, and the bot fetches the third itself.
 */
export interface ConnectionKey {
  url: string;
  token: string;
  shop: string;
}

/** Read a `lmk_…` key, or say why it cannot be read. */
export function readConnectionKey(raw: string): ConnectionKey | { error: string } {
  const trimmed = raw.trim();

  if (!trimmed.startsWith('lmk_')) {
    return { error: 'That does not look like a LaundryMate connection key — it should start with lmk_.' };
  }

  let decoded: unknown;

  try {
    const body = trimmed.slice(4).replace(/-/g, '+').replace(/_/g, '/');
    decoded = JSON.parse(Buffer.from(body, 'base64').toString('utf8'));
  } catch {
    return { error: 'That key is damaged — copy it again from LaundryMate, all of it.' };
  }

  const d = decoded as Partial<ConnectionKey> | null;

  if (!d || typeof d.url !== 'string' || typeof d.token !== 'string') {
    return { error: 'That key is missing something — issue a new one in LaundryMate.' };
  }

  if (!/^https?:\/\//.test(d.url)) return { error: 'That key points somewhere that is not a web address.' };

  return { url: d.url.replace(/\/+$/, ''), token: d.token, shop: typeof d.shop === 'string' ? d.shop : '' };
}

/**
 * Finish pairing: tell the shop's LaundryMate where to send order updates,
 * and keep the secret it signs them with.
 *
 * Done here rather than by hand because only this code knows the notify URL —
 * it depends on where PicAssist itself is deployed, which is not something a
 * shop owner in another company should be asked to know.
 */
export async function registerCallback(
  key: ConnectionKey,
  tenantId: string,
  baseUrl: string,
): Promise<{ secret: string } | { error: string }> {
  const callback = `${baseUrl.replace(/\/+$/, '')}/api/laundrymate/notify/${encodeURIComponent(tenantId)}`;

  try {
    const res = await fetch(`${key.url}/api/v1/bot/callback`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ callback_url: callback }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });

    const body = await res.json().catch(() => null) as
      | { data?: { callback_secret?: string }; message?: string; code?: string }
      | null;

    if (!res.ok) {
      /*
       * LaundryMate refuses a plain-http callback, which on a real deployment
       * means PicAssist is reachable over http and the shop should be told
       * that rather than left guessing why updates never arrive.
       */
      if (body?.code === 'callback_insecure') {
        return { error: `LaundryMate will not send updates to ${callback} because it is not https.` };
      }

      if (res.status === 401) return { error: 'That key has been revoked — issue a new one in LaundryMate.' };

      return { error: body?.message || `LaundryMate refused the callback (HTTP ${res.status}).` };
    }

    const secret = body?.data?.callback_secret;

    if (typeof secret !== 'string' || secret === '') {
      return { error: 'LaundryMate accepted the callback but sent no signing secret.' };
    }

    return { secret };
  } catch (e) {
    const why = e instanceof Error && e.name === 'TimeoutError' ? 'did not answer in time' : 'could not be reached';

    return { error: `The shop's LaundryMate ${why}. Check the address in the key and try again.` };
  }
}
