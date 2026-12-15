/**
 * PicAssist WhatsApp bot engine (TypeScript twin of backend/app/Bot/Engine.php).
 *
 * Pure logic: given who sent what, it reads and writes the store and returns the messages to send.
 * It knows nothing about WhatsApp's API, so the same engine runs the simulator and the real webhook.
 * Keep this file and Engine.php in step: both must pass backend/tests/Bot/scenarios.json.
 */
import type { BotStore, Button, Customer, Fulfilment, InMessage, ListRow, Order, OutMessage, Outgoing, Service, ShopSettings, Template } from './types';

const DONE = ['delivered', 'collected', 'cancelled'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const GREETING = /^(hi+|hii+|hello+|hey+|helo|hlo|namaste|namaskar|start|menu|main menu|0|hai|hy)[.!\s]*$/i;
const YES = /^(yes|y|ok|okay|confirm|haan|ha|han|ji|haa|sure|done|book|correct)\b/i;
const NO = /^(no|n|nahi|nhi|cancel|stop|nope|mat)\b/i;

export function normalizePhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  return d.length === 10 ? `91${d}` : d;
}

export function displayPhone(p: string): string {
  return p.length === 12 && p.startsWith('91') ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : `+${p}`;
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const btn = (id: string, title: string): Button => ({ id, title: cut(title, 20) });
const row = (id: string, title: string, description?: string): ListRow =>
  description ? { id, title: cut(title, 24), description: cut(description, 72) } : { id, title: cut(title, 24) };
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const firstName = (n: string | null) => (n ? n.split(' ')[0] : 'there');

function titleCase(s: string) {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Statuses the owner can move an order to next (used by the owner page). */
export function nextStatuses(tpl: Template, o: Order): string[] {
  const pipe = tpl.pipelines[o.fulfilment];
  const i = pipe.indexOf(o.status);
  if (i < 0 || i === pipe.length - 1) return [];
  const ahead = pipe.slice(i + 1);
  return ahead[0] !== 'ready' && ahead.includes('ready') ? [ahead[0], 'ready'] : [ahead[0]];
}

export class BotEngine {
  private s: ShopSettings;
  private out: Outgoing[] = [];

  constructor(private store: BotStore, private tpl: Template, private now: Date) {
    this.s = store.getSettings();
  }

  // ---------- time ----------
  private local(d: Date) {
    return new Date(d.getTime() + this.s.utcOffsetMinutes * 60000); // read with getUTC* only
  }
  private fmtTime(h: number, m: number, withPeriod = true) {
    const p = h >= 12 ? 'pm' : 'am';
    const hh = h % 12 === 0 ? 12 : h % 12;
    return `${hh}${m ? ':' + String(m).padStart(2, '0') : ''}${withPeriod ? ' ' + p : ''}`;
  }
  private fmtStamp(iso: string) {
    const l = this.local(new Date(iso));
    return `${l.getUTCDate()} ${MONTHS[l.getUTCMonth()]}, ${this.fmtTime(l.getUTCHours(), l.getUTCMinutes())}`;
  }
  private fmtRange(a: string, b: string) {
    const [ah, am] = a.split(':').map(Number);
    const [bh, bm] = b.split(':').map(Number);
    const samePeriod = (ah >= 12) === (bh >= 12);
    return samePeriod ? `${this.fmtTime(ah, am, false)}–${this.fmtTime(bh, bm)}` : `${this.fmtTime(ah, am)}–${this.fmtTime(bh, bm)}`;
  }

  /** Next pickup slots over the coming 4 days that start at least an hour from now. */
  slots(): { id: string; label: string }[] {
    const res: { id: string; label: string }[] = [];
    const nowLocal = this.local(this.now);
    const today = Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate());
    for (let d = 0; d < 4 && res.length < 6; d++) {
      const day = new Date(today + d * 86400000);
      if (this.s.closedDays.includes(day.getUTCDay())) continue;
      for (const slot of this.s.pickupSlots) {
        const [a, b] = slot.split('-');
        const [h, m] = a.split(':').map(Number);
        const startLocal = today + d * 86400000 + (h * 60 + m) * 60000;
        if (startLocal < nowLocal.getTime() + 3600000) continue;
        const ymd = day.toISOString().slice(0, 10);
        const dayWord = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${DAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
        res.push({ id: `slot:${ymd}:${slot}`, label: `${dayWord}, ${this.fmtRange(a, b)}` });
        if (res.length >= 6) break;
      }
    }
    return res;
  }

  // ---------- helpers ----------
  private send(to: string, message: OutMessage) {
    this.out.push({ to, message });
  }
  private services(): Service[] {
    return this.store.listServices().filter((x) => x.active !== false);
  }
  private service(code: string | undefined) {
    return this.services().find((x) => x.code === code) || null;
  }
  private matchService(text: string): Service | null {
    const t = ` ${text.toLowerCase().replace(/[^a-z0-9&ऀ-ॿ ]/g, ' ').replace(/\s+/g, ' ')} `;
    let best: Service | null = null;
    let bestLen = 0;
    for (const sv of this.services()) {
      for (const w of [sv.name.toLowerCase(), sv.code.toLowerCase().replace(/_/g, ' '), ...(sv.synonyms || [])]) {
        if (w.length > bestLen && t.includes(` ${w.toLowerCase()} `)) { best = sv; bestLen = w.length; }
      }
    }
    return best;
  }
  private role(phone: string): 'owner' | 'rider' | 'customer' {
    if (this.s.ownerPhones.includes(phone)) return 'owner';
    if (this.s.riderPhones.includes(phone)) return 'rider';
    return 'customer';
  }
  private customer(phone: string): Customer {
    return this.store.getCustomer(phone) || {
      phone, name: null, address: null, lat: null, lng: null, state: 'new', ctx: {}, lastOrderCode: null,
      createdAt: this.now.toISOString(), lastInboundAt: null,
    };
  }
  private pipeline(o: Order) {
    return this.tpl.pipelines[o.fulfilment];
  }
  private label(status: string) {
    return this.tpl.statusLabels[status] || status;
  }
  private fill(text: string, vars: Record<string, string>) {
    return text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  }

  // ---------- entry points ----------
  /** A WhatsApp message arrived from `from`. */
  handle(fromRaw: string, msg: InMessage): Outgoing[] {
    this.out = [];
    const from = normalizePhone(fromRaw);
    const role = this.role(from);
    if (role === 'customer') this.handleCustomer(from, msg);
    else this.handleStaff(from, msg, role);
    return this.out;
  }

  /** The owner changed an order from the owner page. */
  ownerUpdate(code: string, status: string, amount: number | null, by = 'owner page'): Outgoing[] {
    this.out = [];
    const o = this.store.getOrder(code);
    if (o) this.applyStatus(o, status, amount, by, null);
    return this.out;
  }

  /** The owner wrote to a customer from the owner page or with the "reply" command. */
  ownerMessage(toRaw: string, text: string): Outgoing[] {
    this.out = [];
    this.send(normalizePhone(toRaw), { type: 'text', text: `${text}\n\n— ${this.s.name}` });
    return this.out;
  }

  // ---------- customer ----------
  private handleCustomer(phone: string, msg: InMessage) {
    const c = this.customer(phone);
    c.lastInboundAt = this.now.toISOString();
    const text = msg.type === 'text' ? msg.text.trim() : '';

    if (msg.type === 'button') this.onButton(c, msg.id);
    else if (msg.type === 'location') this.onLocation(c, msg);
    else if (GREETING.test(text) || c.state === 'new') this.greet(c);
    else this.onText(c, text);

    this.store.saveCustomer(c);
  }

  private greet(c: Customer) {
    c.ctx = {};
    if (!c.name) {
      c.state = 'ask_name';
      this.send(c.phone, {
        type: 'text',
        text: `Namaste! 🙏 Welcome to *${this.s.name}*.\n\nI'm Pia, the shop's WhatsApp assistant. ${this.tpl.intro}\n\nMay I know your name?`,
      });
      return;
    }
    this.menu(c, `Hi ${firstName(c.name)}! 👋 Welcome back to *${this.s.name}*.`);
  }

  private menu(c: Customer, lead: string) {
    c.state = 'idle';
    c.ctx = {};
    const third = c.lastOrderCode ? btn('menu:repeat', 'Repeat last order') : btn('menu:prices', 'Price list');
    this.send(c.phone, {
      type: 'buttons',
      text: `${lead}\n\nWhat would you like to do?`,
      buttons: [btn('menu:book', 'Book a service'), btn('menu:status', 'Track my order'), third],
      footer: 'Type menu anytime to start again',
    });
  }

  private onText(c: Customer, text: string) {
    switch (c.state) {
      case 'ask_name': {
        const intent = this.intent(text);
        if (intent && intent !== 'thanks') { c.state = 'idle'; this.runIntent(c, intent, text); return; }
        const clean = text.replace(/^(my name is|i am|i'm|mera naam|naam)\s+/i, '').replace(/[^\p{L} .'-]/gu, '').trim();
        if (clean.length < 2 || clean.length > 40 || clean.split(/\s+/).length > 4) {
          this.send(c.phone, { type: 'text', text: 'Please type just your name, for example: Ramesh Kumar' });
          return;
        }
        c.name = titleCase(clean);
        this.menu(c, `Nice to meet you, ${firstName(c.name)}! 😊`);
        return;
      }
      case 'choose_service': {
        const sv = this.matchService(text);
        if (sv) return this.chooseService(c, sv);
        break;
      }
      case 'choose_fulfilment': {
        const t = text.toLowerCase();
        if (/pick|ghar|home|door|collect from|le jao|aake/.test(t)) return this.chooseFulfilment(c, 'pickup');
        if (/visit|store|shop|drop|myself|aaunga|aaungi|khud/.test(t)) return this.chooseFulfilment(c, 'store');
        this.askFulfilment(c, 'Please tap one of the options below 👇');
        return;
      }
      case 'choose_address': {
        if (YES.test(text) || /same|saved/i.test(text)) return this.useAddress(c, c.address || '');
        if (text.length >= 8) return this.useAddress(c, text);
        break;
      }
      case 'ask_address': {
        if (text.length >= 8 && !GREETING.test(text)) return this.useAddress(c, text);
        this.send(c.phone, { type: 'text', text: 'Please send your full pickup address: house number, street and a landmark. Or share your location 📍' });
        return;
      }
      case 'choose_slot': {
        this.askSlot(c, 'Please choose a pickup time from the list 👇');
        return;
      }
      case 'confirm': {
        if (YES.test(text)) return this.confirm(c);
        if (NO.test(text)) return this.menu(c, 'No problem, I have not booked anything. 👍');
        this.showSummary(c);
        return;
      }
    }
    const intent = this.intent(text);
    if (intent) this.runIntent(c, intent, text);
    else this.handoff(c, text);
  }

  private intent(text: string): string | null {
    const t = text.toLowerCase();
    if (/thank|thx|dhanyavad|dhanyawad|shukriya/.test(t)) return 'thanks';
    if (/\b(call|talk|human|person|owner|manager|baat)\b/.test(t)) return 'human';
    if (/status|track|\bready\b|\bkab\b|where is my|mera order|my order|order kaha/.test(t)) return 'status';
    if (/price|rate|cost|charge|kitna|kitne|how much|list|paisa/.test(t)) return 'prices';
    if (/timing|time|open|close|khula|band|hours/.test(t)) return 'hours';
    if (/address|location|where|kahan|kaha|direction|map/.test(t)) return 'address';
    if (/book|pick ?up|order|iron|wash|press|clean|kapd|dhul|dhona|laundry/.test(t) || this.matchService(text)) return 'book';
    return null;
  }

  private runIntent(c: Customer, intent: string, text: string) {
    switch (intent) {
      case 'thanks':
        return this.menu(c, `You're welcome, ${firstName(c.name)}! 🙏`);
      case 'human':
        return this.handoff(c, text, true);
      case 'status':
        return this.showStatus(c);
      case 'prices':
        return this.priceList(c);
      case 'hours':
      case 'address':
        c.state = 'idle';
        this.send(c.phone, {
          type: 'buttons',
          text: `🕘 We're open ${this.s.hours}.\n📍 ${this.s.address}${this.s.mapsUrl ? `\n🗺 ${this.s.mapsUrl}` : ''}`,
          buttons: [btn('menu:book', 'Book a service'), btn('menu:prices', 'Price list')],
        });
        return;
      case 'book': {
        const sv = this.matchService(text);
        if (sv) return this.chooseService(c, sv);
        return this.startBooking(c);
      }
    }
  }

  private handoff(c: Customer, text: string, asked = false) {
    c.state = 'idle';
    this.send(c.phone, {
      type: 'buttons',
      text: asked
        ? `Sure! I've asked the team at ${this.s.name} to reply to you here. 🙏\nYou can also call us during ${this.s.hours}.`
        : `Sorry, I didn't understand that. 🙏 I've sent your message to the team at ${this.s.name}; someone will reply here soon.`,
      buttons: [btn('menu:book', 'Book a service'), btn('menu:status', 'Track my order'), btn('menu:prices', 'Price list')],
    });
    for (const o of this.s.ownerPhones) {
      this.send(o, {
        type: 'text',
        text: `💬 ${c.name || 'A customer'} (${displayPhone(c.phone)}) ${asked ? 'wants to talk to you' : 'asked something Pia could not answer'}:\n"${cut(text, 300)}"\n\nReply with: reply ${c.phone} your message`,
      });
    }
  }

  private onButton(c: Customer, id: string) {
    const [kind, arg] = [id.split(':')[0], id.slice(id.indexOf(':') + 1)];
    if (kind === 'menu') {
      if (arg === 'book') return this.startBooking(c);
      if (arg === 'status') return this.showStatus(c);
      if (arg === 'prices') return this.priceList(c);
      if (arg === 'repeat') return this.repeat(c);
      if (arg === 'shop') return this.handoff(c, 'Wants to talk to the shop', true);
      return c.name ? this.menu(c, `Sure, ${firstName(c.name)}.`) : this.greet(c);
    }
    if (kind === 'svc') {
      const sv = this.service(arg);
      return sv ? this.chooseService(c, sv) : this.startBooking(c);
    }
    if (kind === 'ful' && c.ctx.service) return this.chooseFulfilment(c, arg as Fulfilment);
    if (kind === 'addr' && c.ctx.service) {
      if (arg === 'saved' && c.address) return this.useAddress(c, c.address);
      c.state = 'ask_address';
      this.send(c.phone, { type: 'text', text: 'Please send your pickup address: house number, street and a landmark. Or share your location 📍' });
      return;
    }
    if (kind === 'slot' && c.ctx.service) {
      const sl = this.slots().find((x) => x.id === id);
      if (!sl) return this.askSlot(c, 'That time is no longer available. Please choose another 👇');
      c.ctx.slot = sl.label;
      return this.showSummary(c);
    }
    if (kind === 'confirm' && c.state === 'confirm') {
      return arg === 'yes' ? this.confirm(c) : this.menu(c, 'No problem, I have not booked anything. 👍');
    }
    if (kind === 'status') {
      const o = this.store.getOrder(arg);
      if (o && o.phone === c.phone) return this.statusCard(c, o);
    }
    if (kind === 'cancel') return this.customerCancel(c, arg);
    // A stale button from an old message: start again from the menu.
    if (c.name) this.menu(c, 'Let’s start again.'); else this.greet(c);
  }

  private onLocation(c: Customer, msg: Extract<InMessage, { type: 'location' }>) {
    if (c.state !== 'ask_address' && c.state !== 'choose_address') {
      return this.menu(c, 'Thanks for sharing your location! 📍');
    }
    c.lat = msg.lat;
    c.lng = msg.lng;
    const where = [msg.name, msg.address].filter(Boolean).join(', ');
    this.useAddress(c, where || `Shared location: https://maps.google.com/?q=${msg.lat},${msg.lng}`);
  }

  // ---------- booking ----------
  private startBooking(c: Customer) {
    c.state = 'choose_service';
    c.ctx = {};
    this.send(c.phone, {
      type: 'list',
      text: `Which service do you need?\n\n${this.tpl.priceNote}`,
      button: 'See services',
      rows: this.services().slice(0, 10).map((sv) => row(`svc:${sv.code}`, sv.name, `${rupees(sv.price)} per ${sv.unit}${sv.description ? ` · ${sv.description}` : ''}`)),
    });
  }

  private chooseService(c: Customer, sv: Service) {
    c.ctx = { service: sv.code };
    const modes = (['store', 'pickup'] as Fulfilment[]).filter((f) => this.tpl.fulfilment[f].enabled && (f === 'store' ? this.s.storeEnabled : this.s.pickupEnabled));
    if (modes.length === 1) return this.chooseFulfilment(c, modes[0]);
    this.askFulfilment(c, `*${sv.name}*: ${rupees(sv.price)} per ${sv.unit}${sv.description ? ` (${sv.description})` : ''}.`);
  }

  private askFulfilment(c: Customer, lead: string) {
    c.state = 'choose_fulfilment';
    this.send(c.phone, {
      type: 'buttons',
      text: `${lead}\n\n${this.tpl.fulfilmentQuestion}`,
      buttons: [btn('ful:store', this.tpl.fulfilment.store.button), btn('ful:pickup', this.tpl.fulfilment.pickup.button), btn('menu:main', 'Main menu')],
    });
  }

  private chooseFulfilment(c: Customer, f: Fulfilment) {
    c.ctx.fulfilment = f === 'pickup' ? 'pickup' : 'store';
    if (c.ctx.fulfilment === 'store') return this.showSummary(c);
    if (c.address) {
      c.state = 'choose_address';
      this.send(c.phone, {
        type: 'buttons',
        text: `Shall we pick up from your saved address?\n📍 ${c.address}`,
        buttons: [btn('addr:saved', 'Yes, same address'), btn('addr:new', 'New address')],
      });
      return;
    }
    c.state = 'ask_address';
    this.send(c.phone, { type: 'text', text: 'Please send your pickup address: house number, street and a landmark. Or share your location 📍' });
  }

  private useAddress(c: Customer, address: string) {
    c.address = address;
    c.ctx.address = address;
    if (!this.s.pickupSlots.length) { c.ctx.slot = 'As soon as possible'; return this.showSummary(c); }
    this.askSlot(c, 'Got it! 📍');
  }

  private askSlot(c: Customer, lead: string) {
    const list = this.slots();
    if (!list.length) { c.ctx.slot = 'Next available time'; return this.showSummary(c); }
    c.state = 'choose_slot';
    this.send(c.phone, {
      type: 'list',
      text: `${lead}\n\nWhen should our delivery person come to pick up your ${this.tpl.itemsWord}?`,
      button: 'Choose time',
      rows: list.map((x) => row(x.id, x.label)),
    });
  }

  private summaryLines(c: Customer) {
    const sv = this.service(c.ctx.service);
    const lines = [`🧺 *${sv?.name}* (${rupees(sv?.price || 0)} per ${sv?.unit})`];
    if (c.ctx.fulfilment === 'pickup') {
      lines.push(`🛵 Pickup: ${c.ctx.slot}`, `📍 ${c.ctx.address}`);
    } else {
      lines.push(`🏪 ${this.tpl.fulfilment.store.summary}`, `📍 ${this.s.address}`, `🕘 ${this.s.hours}`);
    }
    return lines.join('\n');
  }

  private showSummary(c: Customer) {
    c.state = 'confirm';
    this.send(c.phone, {
      type: 'buttons',
      text: `Please confirm your order:\n\n${this.summaryLines(c)}\n\n${this.tpl.priceNote}`,
      buttons: [btn('confirm:yes', 'Confirm order'), btn('confirm:no', 'Cancel')],
    });
  }

  private confirm(c: Customer) {
    const sv = this.service(c.ctx.service);
    if (!sv) return this.startBooking(c);
    const at = this.now.toISOString();
    const code = `${this.tpl.orderPrefix}${this.store.nextOrderNumber()}`;
    const o: Order = {
      code, phone: c.phone, customerName: c.name || 'Customer', serviceCode: sv.code, serviceName: sv.name, unit: sv.unit, unitPrice: sv.price,
      fulfilment: c.ctx.fulfilment === 'pickup' ? 'pickup' : 'store', address: c.ctx.fulfilment === 'pickup' ? c.ctx.address || c.address : null,
      slotLabel: c.ctx.fulfilment === 'pickup' ? c.ctx.slot || null : null, status: 'placed', amount: null, createdAt: at, updatedAt: at,
      history: [{ status: 'placed', at, by: 'customer' }],
    };
    const summary = this.summaryLines(c);
    this.store.saveOrder(o);
    c.lastOrderCode = code;
    c.state = 'idle';
    c.ctx = {};
    this.send(c.phone, {
      type: 'buttons',
      text: `✅ Order *#${code}* is confirmed!\n\n${summary}\n\nI'll message you here at every step. Type *status* anytime to check your order.`,
      buttons: [btn(`status:${code}`, 'Track this order'), btn('menu:book', 'Book another')],
    });
    for (const p of this.s.ownerPhones) this.send(p, this.ownerCard(o, '🆕 New order'));
    if (o.fulfilment === 'pickup') for (const p of this.s.riderPhones) this.send(p, this.riderCard(o, '🛵 New pickup'));
  }

  private repeat(c: Customer) {
    const last = c.lastOrderCode ? this.store.getOrder(c.lastOrderCode) : null;
    const sv = last ? this.service(last.serviceCode) : null;
    if (!last || !sv) return this.startBooking(c);
    c.ctx = { service: sv.code, fulfilment: last.fulfilment };
    if (last.fulfilment === 'pickup') {
      const addr = last.address || c.address;
      if (addr) { c.ctx.address = addr; return this.askSlot(c, `Repeating your last order: *${sv.name}*, pickup from 📍 ${addr}`); }
      return this.chooseFulfilment(c, 'pickup');
    }
    this.showSummary(c);
  }

  // ---------- status ----------
  private activeOrders(phone: string) {
    return this.store.listOrders({ phone, activeOnly: true });
  }

  private showStatus(c: Customer) {
    c.state = 'idle';
    const list = this.activeOrders(c.phone);
    if (!list.length) {
      const last = this.store.listOrders({ phone: c.phone })[0];
      this.send(c.phone, {
        type: 'buttons',
        text: last ? `You have no open orders right now. Your last order *#${last.code}* is ${this.label(last.status).toLowerCase()}.` : 'You have no orders with us yet.',
        buttons: [btn('menu:book', 'Book a service'), btn('menu:prices', 'Price list')],
      });
      return;
    }
    if (list.length === 1) return this.statusCard(c, list[0]);
    this.send(c.phone, {
      type: 'list',
      text: `You have ${list.length} open orders. Which one would you like to check?`,
      button: 'My orders',
      rows: list.slice(0, 10).map((o) => row(`status:${o.code}`, `#${o.code} · ${o.serviceName}`, this.label(o.status))),
    });
  }

  private timeline(o: Order) {
    if (o.status === 'cancelled') return `❌ Cancelled on ${this.fmtStamp(o.updatedAt)}`;
    const reached = new Map(o.history.map((h) => [h.status, h.at]));
    const idx = this.pipeline(o).indexOf(o.status);
    return this.pipeline(o).map((st, i) => {
      const at = reached.get(st);
      if (i <= idx) return `✅ ${this.label(st)}${at ? ` · ${this.fmtStamp(at)}` : ''}`;
      return `⚪ ${this.label(st)}`;
    }).join('\n');
  }

  private statusCard(c: Customer, o: Order) {
    c.state = 'idle';
    const lines = [`Order *#${o.code}* · ${o.serviceName}`, `Status: *${this.label(o.status)}*`, '', this.timeline(o)];
    if (o.amount !== null) lines.push('', `💰 Amount: ${rupees(o.amount)}${this.s.upiId ? ` · UPI: ${this.s.upiId}` : ''}`);
    if (o.fulfilment === 'pickup' && o.slotLabel && o.status === 'placed') lines.push('', `🛵 Pickup: ${o.slotLabel}`);
    const buttons = o.status === 'placed' ? [btn(`cancel:${o.code}`, 'Cancel order'), btn('menu:main', 'Main menu')] : [btn('menu:main', 'Main menu'), btn('menu:book', 'Book a service')];
    this.send(c.phone, { type: 'buttons', text: lines.join('\n'), buttons });
  }

  private customerCancel(c: Customer, code: string) {
    const o = this.store.getOrder(code);
    if (!o || o.phone !== c.phone) return this.menu(c, 'I could not find that order.');
    if (o.status !== 'placed') {
      return this.menu(c, `Order *#${o.code}* can't be cancelled here because it is already ${this.label(o.status).toLowerCase()}. Please call the shop.`);
    }
    o.status = 'cancelled';
    o.updatedAt = this.now.toISOString();
    o.history.push({ status: 'cancelled', at: o.updatedAt, by: 'customer' });
    this.store.saveOrder(o);
    this.menu(c, `Order *#${o.code}* is cancelled. 👍`);
    for (const p of this.s.ownerPhones) this.send(p, { type: 'text', text: `❌ ${o.customerName} cancelled order #${o.code} (${o.serviceName}).` });
    if (o.fulfilment === 'pickup') for (const p of this.s.riderPhones) this.send(p, { type: 'text', text: `❌ Pickup for #${o.code} is cancelled. No need to go.` });
  }

  private priceList(c: Customer) {
    c.state = 'idle';
    const lines = this.services().map((sv) => `• ${sv.name}: ${rupees(sv.price)} per ${sv.unit}`);
    this.send(c.phone, {
      type: 'buttons',
      text: `*${this.s.name} price list*\n\n${lines.join('\n')}\n\n${this.tpl.priceNote}`,
      buttons: [btn('menu:book', 'Book a service'), btn('menu:main', 'Main menu')],
    });
  }

  // ---------- owner and delivery staff ----------
  private nextSteps(o: Order, role: 'owner' | 'rider'): string[] {
    const pipe = this.pipeline(o);
    const i = pipe.indexOf(o.status);
    if (i < 0 || i === pipe.length - 1) return [];
    const ahead = pipe.slice(i + 1);
    if (role === 'rider') return ahead.filter((st) => ['picked_up', 'out_for_delivery', 'delivered'].includes(st)).slice(0, 1);
    const steps = [ahead[0]];
    if (ahead[0] !== 'ready' && ahead.includes('ready')) steps.push('ready');
    return steps;
  }

  private ownerButtons(o: Order, role: 'owner' | 'rider'): Button[] {
    const b = this.nextSteps(o, role).map((st) => btn(`o:${o.code}:${st}`, this.tpl.ownerActions[st] || this.label(st)));
    if (role === 'owner' && o.status === 'placed') b.push(btn(`o:${o.code}:cancelled`, 'Cancel order'));
    return b.slice(0, 3);
  }

  private orderDetails(o: Order) {
    const lines = [
      `*#${o.code}* · ${o.serviceName} (${rupees(o.unitPrice)} per ${o.unit})`,
      `👤 ${o.customerName} · ${displayPhone(o.phone)}`,
      o.fulfilment === 'pickup' ? `🛵 Pickup: ${o.slotLabel || 'not set'}\n📍 ${o.address}` : '🏪 Customer will drop off at the store',
      `Status: *${this.label(o.status)}*${o.amount !== null ? ` · ${rupees(o.amount)}` : ''}`,
    ];
    return lines.join('\n');
  }

  private ownerCard(o: Order, lead: string): OutMessage {
    const buttons = this.ownerButtons(o, 'owner');
    const text = `${lead}\n\n${this.orderDetails(o)}`;
    return buttons.length ? { type: 'buttons', text, buttons } : { type: 'text', text };
  }

  private riderCard(o: Order, lead: string): OutMessage {
    const maps = o.address ? `\n🗺 https://maps.google.com/?q=${encodeURIComponent(o.address)}` : '';
    const buttons = this.ownerButtons(o, 'rider');
    const text = `${lead}\n\n${this.orderDetails(o)}${maps}`;
    return buttons.length ? { type: 'buttons', text, buttons } : { type: 'text', text };
  }

  private staffHelp(phone: string, role: 'owner' | 'rider') {
    if (role === 'rider') {
      this.send(phone, {
        type: 'buttons',
        text: `🛵 Delivery mode for *${this.s.name}*\n\n• *orders*: your pickups and deliveries\n• *L1001 picked*: mark picked up\n• *L1001 delivered*: mark delivered`,
        buttons: [btn('o:orders', 'My tasks')],
      });
      return;
    }
    this.send(phone, {
      type: 'buttons',
      text: `👋 Owner mode for *${this.s.name}*\n\n• *orders*: open orders\n• *L1001*: open one order\n• *L1001 ready 180*: update status and bill\n• *prices*: see prices\n• *price iron 12*: change a price\n• *reply 9876543210 message*: message a customer\n\nStatus words: picked, received, process, ready, out, delivered, collected, cancel`,
      buttons: [btn('o:orders', 'Open orders')],
    });
  }

  private openOrders(role: 'owner' | 'rider') {
    const all = this.store.listOrders({ activeOnly: true });
    return role === 'rider'
      ? all.filter((o) => o.fulfilment === 'pickup' && ['placed', 'ready', 'out_for_delivery'].includes(o.status))
      : all;
  }

  private handleStaff(phone: string, msg: InMessage, role: 'owner' | 'rider') {
    const me = this.customer(phone);
    me.lastInboundAt = this.now.toISOString();
    if (!me.name) me.name = role === 'owner' ? 'Owner' : 'Delivery';
    const text = msg.type === 'text' ? msg.text.trim() : '';

    if (msg.type === 'button') {
      const parts = msg.id.split(':');
      if (parts[0] === 'o' && parts[1] === 'orders') this.listOpen(phone, role);
      else if (parts[0] === 'o' && parts.length === 3) {
        const o = this.store.getOrder(parts[1]);
        if (!o) this.send(phone, { type: 'text', text: 'Order not found.' });
        else if (parts[2] === 'view') this.send(phone, role === 'owner' ? this.ownerCard(o, '📋 Order') : this.riderCard(o, '📋 Task'));
        else if (parts[2] === 'ready_skip') this.applyStatus(o, 'ready', null, role, phone);
        else this.staffSet(me, o, parts[2], null, role);
      } else this.staffHelp(phone, role);
      this.store.saveCustomer(me);
      return;
    }

    if (me.state === 'await_amount' && me.ctx.code) {
      const n = Number(text.replace(/[₹,\s]|rs\.?/gi, ''));
      const o = this.store.getOrder(me.ctx.code);
      me.state = 'idle';
      me.ctx = {};
      if (o && Number.isFinite(n) && n > 0) { this.applyStatus(o, 'ready', Math.round(n), role, phone); this.store.saveCustomer(me); return; }
      if (o && /^skip$/i.test(text)) { this.applyStatus(o, 'ready', null, role, phone); this.store.saveCustomer(me); return; }
    }

    let m: RegExpMatchArray | null;
    if (!text || GREETING.test(text) || /^help$/i.test(text)) this.staffHelp(phone, role);
    else if (/^(orders|open|today|tasks|list)$/i.test(text)) this.listOpen(phone, role);
    else if (role === 'owner' && /^prices?$/i.test(text)) {
      this.send(phone, { type: 'text', text: this.services().map((sv) => `• ${sv.name} (${sv.code}): ${rupees(sv.price)} per ${sv.unit}`).join('\n') });
    } else if (role === 'owner' && (m = text.match(/^price\s+(.+?)\s+(\d+)$/i))) {
      const sv = this.matchService(m[1]) || this.services().find((x) => x.code.toLowerCase() === m![1].toLowerCase()) || null;
      if (!sv) this.send(phone, { type: 'text', text: `I couldn't find a service called "${m[1]}". Type *prices* to see the list.` });
      else {
        sv.price = Number(m[2]);
        this.store.saveService(sv);
        this.send(phone, { type: 'text', text: `✅ ${sv.name} is now ${rupees(sv.price)} per ${sv.unit}.` });
      }
    } else if (role === 'owner' && (m = text.match(/^reply\s+(\+?\d[\d\s-]{8,15}\d)\s+([\s\S]+)$/i))) {
      const to = normalizePhone(m[1]);
      this.send(to, { type: 'text', text: `${m[2].trim()}\n\n— ${this.s.name}` });
      this.send(phone, { type: 'text', text: `✅ Sent to ${displayPhone(to)}.` });
    } else if ((m = text.match(/^#?([a-z]\d{3,})\b\s*([a-z_]+)?\s*(?:rs\.?|₹)?\s*(\d+)?/i))) {
      const o = this.store.getOrder(m[1].toUpperCase());
      if (!o) this.send(phone, { type: 'text', text: `Order ${m[1].toUpperCase()} not found.` });
      else if (!m[2]) this.send(phone, role === 'owner' ? this.ownerCard(o, '📋 Order') : this.riderCard(o, '📋 Task'));
      else {
        const word = this.tpl.statusWords[m[2].toLowerCase()];
        if (!word) this.send(phone, { type: 'text', text: `I don't know the status "${m[2]}". Use: picked, received, process, ready, out, delivered, collected or cancel.` });
        else this.staffSet(me, o, word, m[3] ? Number(m[3]) : null, role, true);
      }
    } else this.staffHelp(phone, role);
    this.store.saveCustomer(me);
  }

  private listOpen(phone: string, role: 'owner' | 'rider') {
    const list = this.openOrders(role);
    if (!list.length) { this.send(phone, { type: 'text', text: role === 'owner' ? 'No open orders right now. 🎉' : 'No pickups or deliveries right now.' }); return; }
    this.send(phone, {
      type: 'list',
      text: `${list.length} open ${list.length === 1 ? 'order' : 'orders'}. Tap one to update it.`,
      button: 'Open orders',
      rows: list.slice(0, 10).map((o) => row(`o:${o.code}:view`, `#${o.code} · ${o.customerName}`, `${o.serviceName} · ${this.label(o.status)}${o.fulfilment === 'pickup' ? ' · pickup' : ''}`)),
    });
  }

  /** A staff member asked for a status. "done" means the last step of that order's pipeline. */
  private staffSet(me: Customer, o: Order, wanted: string, amount: number | null, role: 'owner' | 'rider', typed = false) {
    let status = wanted;
    if (status === 'done') status = this.pipeline(o).at(-1) as string;
    if (status === 'delivered' && o.fulfilment === 'store') status = 'collected';
    if (status === 'collected' && o.fulfilment === 'pickup') status = 'delivered';
    if (role === 'rider' && !['picked_up', 'out_for_delivery', 'delivered'].includes(status)) {
      this.send(me.phone, { type: 'text', text: 'Delivery staff can mark orders as picked up, out for delivery or delivered.' });
      return;
    }
    if (status === 'ready' && amount === null && !typed && role === 'owner') {
      me.state = 'await_amount';
      me.ctx = { code: o.code };
      this.send(me.phone, {
        type: 'buttons',
        text: `What's the final bill for *#${o.code}*? Type the amount, for example *180*.\nPia will send it to ${o.customerName} with the ready message.`,
        buttons: [btn(`o:${o.code}:ready_skip`, 'Skip amount')],
      });
      return;
    }
    this.applyStatus(o, status, amount, role, me.phone);
  }

  /** Moves an order to a new status and tells the customer, the other staff and the person who changed it. */
  private applyStatus(o: Order, status: string, amount: number | null, by: string, actor: string | null) {
    const pipe = this.pipeline(o);
    const from = pipe.indexOf(o.status);
    const to = pipe.indexOf(status);
    const ok = status === 'cancelled' ? !DONE.includes(o.status) : to > from && from >= 0;
    if (!ok) {
      if (actor) this.send(actor, { type: 'text', text: `#${o.code} is already *${this.label(o.status)}*, so it can't be marked ${this.label(status).toLowerCase()}.` });
      return;
    }
    o.status = status;
    if (amount !== null) o.amount = amount;
    o.updatedAt = this.now.toISOString();
    o.history.push({ status, at: o.updatedAt, by });
    this.store.saveOrder(o);

    const c = this.store.getCustomer(o.phone);
    const amountLine = o.amount !== null && ['ready', 'out_for_delivery'].includes(status)
      ? `\n💰 Amount: ${rupees(o.amount)}${this.s.upiId ? `\nPay by UPI to *${this.s.upiId}* or in cash.` : ''}`
      : '';
    const key = status === 'ready' ? `ready_${o.fulfilment}` : status;
    const tpl = this.tpl.customerUpdates[key];
    if (tpl) {
      this.send(o.phone, {
        type: 'text',
        text: this.fill(tpl, {
          code: o.code, name: firstName(c?.name || o.customerName), shop: this.s.name, address: this.s.address, hours: this.s.hours,
          amount: amountLine, review: this.s.reviewUrl ? `\n\n⭐ Happy with our service? Please leave us a review: ${this.s.reviewUrl}` : '',
        }),
      });
    }
    if (actor) {
      const card = this.s.ownerPhones.includes(actor) ? this.ownerCard(o, `✅ Updated #${o.code}`) : this.riderCard(o, `✅ Updated #${o.code}`);
      this.send(actor, card);
    }
    for (const p of this.s.ownerPhones) if (p !== actor) this.send(p, { type: 'text', text: `ℹ️ #${o.code} is now *${this.label(status)}* (by ${by}).` });
    if (o.fulfilment === 'pickup') {
      for (const p of this.s.riderPhones) {
        if (p === actor) continue;
        if (status === 'ready') this.send(p, this.riderCard(o, '📦 Ready to deliver'));
        if (status === 'cancelled') this.send(p, { type: 'text', text: `❌ #${o.code} is cancelled.` });
      }
    }
  }
}
