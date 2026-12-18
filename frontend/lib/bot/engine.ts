/**
 * PicAssist WhatsApp bot engine (TypeScript twin of backend/app/Bot/Engine.php).
 *
 * Pure logic: given who sent what, it reads and writes the store and returns the messages to send.
 * It knows nothing about WhatsApp's API, so the same engine runs the simulator and the real webhook.
 * Business rules (laundry, grocery, vegetables, salon, gym) come from the template JSON.
 * Keep this file and Engine.php in step: both must pass backend/tests/Bot/scenarios.json.
 */
import type { BotStore, Button, Customer, Fulfilment, InMessage, ListRow, Order, OrderItem, OutMessage, Outgoing, Service, ShopSettings, Template } from './types';

const FINAL = ['delivered', 'collected', 'completed', 'cancelled'];
const CANCELLABLE = ['placed', 'confirmed'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const GREETING = /^(hi+|hii+|hello+|hey+|helo|hlo|namaste|namaskar|start|menu|main menu|0|hai|hy)[.!\s]*$/i;
const YES = /^(yes|y|ok|okay|confirm|haan|ha|han|ji|haa|sure|done|book|correct)\b/i;
const NO = /^(no|n|nahi|nhi|cancel|stop|nope|mat)\b/i;
const CHECKOUT = /^(checkout|check out|done|bas|that'?s all|thats it|place order|order now|confirm|yes|ok|haan)\b/i;

export function normalizePhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  return d.length === 10 ? `91${d}` : d;
}

export function displayPhone(p: string): string {
  return p.length === 12 && p.startsWith('91') ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : `+${p}`;
}

export function isFinal(status: string) {
  return FINAL.includes(status);
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const btn = (id: string, title: string): Button => ({ id, title: cut(title, 20) });
const row = (id: string, title: string, description?: string): ListRow =>
  description ? { id, title: cut(title, 24), description: cut(description, 72) } : { id, title: cut(title, 24) };
export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const firstName = (n: string | null) => (n ? n.split(' ')[0] : 'there');
export const priceText = (price: number, unit: string) => (price === 0 ? 'Free' : unit ? `${rupees(price)} per ${unit}` : rupees(price));

function titleCase(s: string) {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Statuses the owner can move an order to next (used by the owner page). */
export function nextStatuses(tpl: Template, o: Order): string[] {
  const pipe = tpl.pipelines[o.fulfilment];
  const i = pipe.indexOf(o.status);
  if (i < 0 || i === pipe.length - 1) return [];
  const ahead = pipe.slice(i + 1);
  const steps = [ahead[0]];
  if (tpl.shortcut && ahead[0] !== tpl.shortcut && ahead.includes(tpl.shortcut)) steps.push(tpl.shortcut);
  return steps;
}

type CartLine = { sv: Service; qty: number };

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

  /** Next time slots over the coming 4 days that start at least an hour from now. */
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
    const t = ` ${text.toLowerCase().replace(/[^a-z0-9&\u0900-\u097f ]/g, ' ').replace(/\s+/g, ' ')} `;
    let best: Service | null = null;
    let bestLen = 0;
    for (const sv of this.services()) {
      for (const w of [sv.name.toLowerCase(), sv.code.toLowerCase().replace(/_/g, ' '), ...(sv.synonyms || [])]) {
        const word = w.toLowerCase().replace(/[^a-z0-9&\u0900-\u097f ]/g, ' ').replace(/\s+/g, ' ').trim();
        if (word && word.length > bestLen && t.includes(` ${word} `)) { best = sv; bestLen = word.length; }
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
  private modes(): Fulfilment[] {
    return (['store', 'pickup'] as Fulfilment[]).filter((f) => this.tpl.fulfilment[f].enabled && (f === 'store' ? this.s.storeEnabled : this.s.pickupEnabled));
  }
  private needsSlot(f: string) {
    return this.tpl.slotFor.includes(f as Fulfilment) && this.s.pickupSlots.length > 0;
  }
  private cap(w: string) {
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  private hasSelection(c: Customer) {
    return !!(c.ctx.service || c.ctx.cart);
  }

  // ---------- cart (grocery, vegetables) ----------
  private cartOf(c: Customer): CartLine[] {
    if (!c.ctx.cart) return [];
    const res: CartLine[] = [];
    for (const part of c.ctx.cart.split(',')) {
      const [code, q] = part.split('*');
      const sv = this.service(code);
      if (sv && Number(q) > 0) res.push({ sv, qty: Number(q) });
    }
    return res;
  }
  private setCart(c: Customer, items: CartLine[]) {
    c.ctx.cart = items.map((i) => `${i.sv.code}*${i.qty}`).join(',');
  }
  private addToCart(c: Customer, sv: Service, qty: number) {
    const items = this.cartOf(c);
    const ex = items.find((i) => i.sv.code === sv.code);
    if (ex) ex.qty = Math.min(ex.qty + qty, 99); else items.push({ sv, qty });
    this.setCart(c, items);
  }
  private qtyText(qty: number, unit: string) {
    return unit ? `${qty} ${unit}` : `${qty}`;
  }
  private cartTotal(items: CartLine[]) {
    return items.reduce((t, i) => t + i.sv.price * i.qty, 0);
  }
  private cartLines(items: CartLine[]) {
    return [...items.map((i) => `• ${i.sv.name} × ${this.qtyText(i.qty, i.sv.unit)}: ${rupees(i.sv.price * i.qty)}`), `*Total: ${rupees(this.cartTotal(items))}*`].join('\n');
  }
  /** "2 kg tomato, 1 kg onion" → cart lines. */
  private parseList(text: string): CartLine[] {
    const parts = text.toLowerCase().split(/,|\n|;|\+|\band\b|\baur\b/);
    const res: CartLine[] = [];
    let digits = false;
    for (const p of parts) {
      const sv = this.matchService(p);
      if (!sv) continue;
      const m = p.match(/(\d+)/);
      if (m) digits = true;
      const qty = m ? Number(m[1]) : 1;
      if (qty < 1 || qty > 99) continue;
      res.push({ sv, qty });
    }
    return digits || res.length >= 2 ? res : [];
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
      buttons: [btn('menu:book', this.tpl.bookButton), btn('menu:status', 'Track my order'), third],
      footer: 'Type menu anytime to start again',
    });
  }

  private onText(c: Customer, text: string) {
    if (this.tpl.cart && ['idle', 'choose_service', 'cart', 'choose_qty'].includes(c.state)) {
      const items = this.parseList(text);
      if (items.length) {
        for (const i of items) this.addToCart(c, i.sv, i.qty);
        return this.showCart(c, `Added ${items.length} ${items.length === 1 ? 'item' : 'items'} to your cart ✅`);
      }
    }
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
      case 'choose_qty': {
        const n = Number(text.replace(/[^\d]/g, ''));
        const sv = this.service(c.ctx.pending);
        if (sv && /\d/.test(text) && n >= 1 && n <= 99) { this.addToCart(c, sv, n); delete c.ctx.pending; return this.showCart(c, `Added ${this.qtyText(n, sv.unit)} ${sv.name} ✅`); }
        const other = this.matchService(text);
        if (other) return this.chooseService(c, other);
        if (sv) return this.askQty(c, sv, 'Please pick a quantity or type a number, for example *2*.');
        break;
      }
      case 'cart': {
        if (CHECKOUT.test(text)) return this.checkout(c);
        const sv = this.matchService(text);
        if (sv) return this.chooseService(c, sv);
        if (NO.test(text)) return this.menu(c, 'No problem, I have not ordered anything. 👍');
        return this.showCart(c, 'Add more items, or tap *Checkout* when you are done.');
      }
      case 'choose_fulfilment': {
        const t = text.toLowerCase();
        if (this.tpl.fulfilment.pickup.enabled && /pick|ghar|home|door|deliver|le jao|aake|bhej/.test(t)) return this.chooseFulfilment(c, 'pickup');
        if (/visit|store|shop|salon|gym|drop|myself|aaunga|aaungi|khud|collect|come/.test(t)) return this.chooseFulfilment(c, 'store');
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
        this.send(c.phone, { type: 'text', text: this.tpl.addressPrompt });
        return;
      }
      case 'choose_slot': {
        this.askSlot(c, 'Please choose a time from the list 👇');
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
    if (/^cancel\b|cancel my|cancel order|cancel booking|cancel appointment/.test(t)) return 'status';
    if (/status|track|\bready\b|\bkab\b|where is my|mera order|my order|order kaha/.test(t)) return 'status';
    if (/price|rate|cost|charge|kitna|kitne|how much|list|paisa|fees|fee\b/.test(t)) return 'prices';
    if (/timing|time|open|close|khula|band|hours/.test(t)) return 'hours';
    if (/address|location|where|kahan|kaha|direction|map/.test(t)) return 'address';
    if (new RegExp(this.tpl.bookWords).test(t) || this.matchService(text)) return 'book';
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
          buttons: [btn('menu:book', this.tpl.bookButton), btn('menu:prices', 'Price list')],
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
      buttons: [btn('menu:book', this.tpl.bookButton), btn('menu:status', 'Track my order'), btn('menu:prices', 'Price list')],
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
    if (kind === 'qty' && c.ctx.pending) {
      const sv = this.service(c.ctx.pending);
      const n = Number(arg);
      if (sv && n >= 1) { this.addToCart(c, sv, n); delete c.ctx.pending; return this.showCart(c, `Added ${this.qtyText(n, sv.unit)} ${sv.name} ✅`); }
    }
    if (kind === 'cart') {
      if (arg === 'more') return this.startBooking(c);
      if (arg === 'checkout') return this.checkout(c);
      if (arg === 'clear') { c.ctx = {}; return this.startBooking(c, 'Your cart is empty now. 🧹'); }
    }
    if (kind === 'ful' && this.hasSelection(c)) return this.chooseFulfilment(c, arg as Fulfilment);
    if (kind === 'addr' && this.hasSelection(c)) {
      if (arg === 'saved' && c.address) return this.useAddress(c, c.address);
      c.state = 'ask_address';
      this.send(c.phone, { type: 'text', text: this.tpl.addressPrompt });
      return;
    }
    if (kind === 'slot' && this.hasSelection(c)) {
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
    if (c.name) this.menu(c, 'Let\u2019s start again.'); else this.greet(c);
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
  private startBooking(c: Customer, lead?: string) {
    c.state = 'choose_service';
    const cart = this.tpl.cart ? c.ctx.cart : undefined;
    c.ctx = cart ? { cart } : {};
    const list = this.services();
    let text: string;
    if (this.tpl.cart) {
      const ex = list.slice(0, 2).map((sv, i) => `${i ? 1 : 2} ${sv.unit ? sv.unit + ' ' : ''}${sv.name.replace(/ \(.*\)$/, '').toLowerCase()}`).join(', ');
      const inCart = this.cartOf(c).length;
      text = `${lead ? lead + '\n\n' : ''}What would you like to order? Pick an item, or type your whole list, for example: *${ex}*${inCart ? `\n\n🛒 ${inCart} ${inCart === 1 ? 'item' : 'items'} in your cart` : ''}\n\n${this.tpl.priceNote}`;
    } else {
      text = `${lead ? lead + '\n\n' : ''}Which service do you need?\n\n${this.tpl.priceNote}`;
    }
    this.send(c.phone, {
      type: 'list',
      text,
      button: this.tpl.cart ? 'See items' : 'See services',
      rows: list.slice(0, 10).map((sv) => row(`svc:${sv.code}`, sv.name, `${priceText(sv.price, sv.unit)}${sv.description ? ` · ${sv.description}` : ''}`)),
    });
  }

  private chooseService(c: Customer, sv: Service) {
    if (this.tpl.cart) return this.askQty(c, sv);
    c.ctx = { service: sv.code };
    const lead = `*${sv.name}*: ${priceText(sv.price, sv.unit)}${sv.description ? ` (${sv.description})` : ''}.`;
    const modes = this.modes();
    if (modes.length === 1) return this.chooseFulfilment(c, modes[0], lead);
    this.askFulfilment(c, lead);
  }

  private askQty(c: Customer, sv: Service, lead?: string) {
    c.state = 'choose_qty';
    c.ctx.pending = sv.code;
    this.send(c.phone, {
      type: 'list',
      text: `${lead ? lead + '\n\n' : ''}*${sv.name}*: ${priceText(sv.price, sv.unit)}${sv.description ? ` (${sv.description})` : ''}.\n\nHow many${sv.unit ? ` (${sv.unit})` : ''}? Pick one or type a number.`,
      button: 'Choose quantity',
      rows: [1, 2, 3, 4, 5, 10].map((n) => row(`qty:${n}`, this.qtyText(n, sv.unit), rupees(n * sv.price))),
    });
  }

  private showCart(c: Customer, lead: string) {
    const items = this.cartOf(c);
    if (!items.length) return this.startBooking(c);
    c.state = 'cart';
    this.send(c.phone, {
      type: 'buttons',
      text: `${lead}\n\n🛒 *Your cart*\n${this.cartLines(items)}\n\nAdd more items, or check out when you're done.`,
      buttons: [btn('cart:more', 'Add more items'), btn('cart:checkout', 'Checkout'), btn('cart:clear', 'Clear cart')],
    });
  }

  private checkout(c: Customer) {
    const items = this.cartOf(c);
    if (!items.length) return this.startBooking(c);
    const lead = `🛒 Your order: ${items.length} ${items.length === 1 ? 'item' : 'items'}, ${rupees(this.cartTotal(items))}.`;
    const modes = this.modes();
    if (modes.length === 1) return this.chooseFulfilment(c, modes[0], lead);
    this.askFulfilment(c, lead);
  }

  private askFulfilment(c: Customer, lead: string) {
    c.state = 'choose_fulfilment';
    const buttons = this.modes().map((f) => btn(`ful:${f}`, this.tpl.fulfilment[f].button));
    buttons.push(btn('menu:main', 'Main menu'));
    this.send(c.phone, { type: 'buttons', text: `${lead}\n\n${this.tpl.fulfilmentQuestion}`, buttons });
  }

  private chooseFulfilment(c: Customer, f: Fulfilment, lead = 'Great!') {
    c.ctx.fulfilment = f === 'pickup' ? 'pickup' : 'store';
    if (c.ctx.fulfilment === 'store') return this.needsSlot('store') ? this.askSlot(c, lead) : this.showSummary(c);
    if (c.address) {
      c.state = 'choose_address';
      this.send(c.phone, {
        type: 'buttons',
        text: `Shall we use your saved address?\n📍 ${c.address}`,
        buttons: [btn('addr:saved', 'Yes, same address'), btn('addr:new', 'New address')],
      });
      return;
    }
    c.state = 'ask_address';
    this.send(c.phone, { type: 'text', text: this.tpl.addressPrompt });
  }

  private useAddress(c: Customer, address: string) {
    c.address = address;
    c.ctx.address = address;
    if (!this.needsSlot('pickup')) { c.ctx.slot = 'As soon as possible'; return this.showSummary(c); }
    this.askSlot(c, 'Got it! 📍');
  }

  private askSlot(c: Customer, lead: string) {
    const list = this.slots();
    if (!list.length) { c.ctx.slot = 'Next available time'; return this.showSummary(c); }
    c.state = 'choose_slot';
    this.send(c.phone, {
      type: 'list',
      text: `${lead}\n\n${this.tpl.slotQuestion[c.ctx.fulfilment === 'pickup' ? 'pickup' : 'store']}`,
      button: 'Choose time',
      rows: list.map((x) => row(x.id, x.label)),
    });
  }

  private summaryLines(c: Customer) {
    const lines: string[] = [];
    if (this.tpl.cart) {
      lines.push(`🛒 *Your order*\n${this.cartLines(this.cartOf(c))}`);
    } else {
      const sv = this.service(c.ctx.service);
      lines.push(`${this.tpl.emoji} *${sv?.name}* (${priceText(sv?.price || 0, sv?.unit || '')})`);
    }
    if (c.ctx.fulfilment === 'pickup') {
      lines.push(`🛵 ${this.tpl.fulfilment.pickup.label}: ${c.ctx.slot}`, `📍 ${c.ctx.address}`);
    } else {
      lines.push(`🏪 ${this.tpl.fulfilment.store.summary}`);
      if (c.ctx.slot) lines.push(`🗓 ${this.tpl.fulfilment.store.label}: ${c.ctx.slot}`);
      lines.push(`📍 ${this.s.address}`, `🕘 ${this.s.hours}`);
    }
    return lines.join('\n');
  }

  private showSummary(c: Customer) {
    c.state = 'confirm';
    this.send(c.phone, {
      type: 'buttons',
      text: `Please confirm your ${this.tpl.orderWord}:\n\n${this.summaryLines(c)}\n\n${this.tpl.priceNote}`,
      buttons: [btn('confirm:yes', `Confirm ${this.tpl.orderWord}`), btn('confirm:no', 'Cancel')],
    });
  }

  private confirm(c: Customer) {
    const at = this.now.toISOString();
    const pickup = c.ctx.fulfilment === 'pickup';
    let items: OrderItem[] | undefined;
    let serviceCode: string, serviceName: string, unit: string, unitPrice: number, amount: number | null = null;
    if (this.tpl.cart) {
      const cart = this.cartOf(c);
      if (!cart.length) return this.startBooking(c);
      items = cart.map((i) => ({ code: i.sv.code, name: i.sv.name, unit: i.sv.unit, price: i.sv.price, qty: i.qty }));
      serviceCode = 'CART';
      serviceName = cut(cart.map((i) => `${i.sv.name} × ${i.qty}`).join(', '), 120);
      unit = '';
      unitPrice = this.cartTotal(cart);
      amount = Math.round(unitPrice);
    } else {
      const sv = this.service(c.ctx.service);
      if (!sv) return this.startBooking(c);
      serviceCode = sv.code; serviceName = sv.name; unit = sv.unit; unitPrice = sv.price;
    }
    const code = `${this.tpl.orderPrefix}${this.store.nextOrderNumber()}`;
    const o: Order = {
      code, phone: c.phone, customerName: c.name || 'Customer', serviceCode, serviceName, unit, unitPrice,
      fulfilment: pickup ? 'pickup' : 'store', address: pickup ? c.ctx.address || c.address : null,
      slotLabel: c.ctx.slot || null, status: 'placed', amount, createdAt: at, updatedAt: at,
      history: [{ status: 'placed', at, by: 'customer' }],
    };
    if (items) o.items = items;
    const summary = this.summaryLines(c);
    this.store.saveOrder(o);
    c.lastOrderCode = code;
    c.state = 'idle';
    c.ctx = {};
    this.send(c.phone, {
      type: 'buttons',
      text: `✅ ${this.cap(this.tpl.orderWord)} *#${code}* is confirmed!\n\n${summary}\n\nI'll message you here at every step. Type *status* anytime to check.`,
      buttons: [btn(`status:${code}`, 'Track this order'), btn('menu:book', 'Book another')],
    });
    for (const p of this.s.ownerPhones) this.send(p, this.ownerCard(o, `🆕 New ${this.tpl.orderWord}`));
    if (o.fulfilment === 'pickup' && this.tpl.riderNotices.placed) for (const p of this.s.riderPhones) this.send(p, this.riderCard(o, this.tpl.riderNotices.placed));
  }

  private repeat(c: Customer) {
    const last = c.lastOrderCode ? this.store.getOrder(c.lastOrderCode) : null;
    if (!last) return this.startBooking(c);
    let what: string;
    if (this.tpl.cart) {
      const lines = (last.items || []).map((i) => ({ sv: this.service(i.code), qty: i.qty })).filter((i): i is CartLine => !!i.sv);
      if (!lines.length) return this.startBooking(c);
      c.ctx = { fulfilment: last.fulfilment };
      this.setCart(c, lines);
      what = `${lines.length} ${lines.length === 1 ? 'item' : 'items'}, ${rupees(this.cartTotal(lines))}`;
    } else {
      const sv = this.service(last.serviceCode);
      if (!sv) return this.startBooking(c);
      c.ctx = { service: sv.code, fulfilment: last.fulfilment };
      what = sv.name;
    }
    const lead = `Repeating your last order: *${what}*`;
    if (last.fulfilment === 'pickup') {
      const addr = last.address || c.address;
      if (!addr) return this.chooseFulfilment(c, 'pickup');
      c.ctx.address = addr;
      if (!this.needsSlot('pickup')) { c.ctx.slot = 'As soon as possible'; return this.showSummary(c); }
      return this.askSlot(c, `${lead} · 📍 ${addr}`);
    }
    if (this.needsSlot('store')) return this.askSlot(c, lead);
    this.showSummary(c);
  }

  // ---------- status ----------
  private showStatus(c: Customer) {
    c.state = 'idle';
    const list = this.store.listOrders({ phone: c.phone, activeOnly: true });
    if (!list.length) {
      const last = this.store.listOrders({ phone: c.phone })[0];
      this.send(c.phone, {
        type: 'buttons',
        text: last ? `You have no open orders right now. Your last order *#${last.code}* is ${this.label(last.status).toLowerCase()}.` : 'You have no orders with us yet.',
        buttons: [btn('menu:book', this.tpl.bookButton), btn('menu:prices', 'Price list')],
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
    if (o.slotLabel && CANCELLABLE.includes(o.status)) {
      lines.push('', o.fulfilment === 'pickup' ? `🛵 ${this.tpl.fulfilment.pickup.label}: ${o.slotLabel}` : `🗓 ${this.tpl.fulfilment.store.label}: ${o.slotLabel}`);
    }
    const buttons = CANCELLABLE.includes(o.status) ? [btn(`cancel:${o.code}`, 'Cancel order'), btn('menu:main', 'Main menu')] : [btn('menu:main', 'Main menu'), btn('menu:book', this.tpl.bookButton)];
    this.send(c.phone, { type: 'buttons', text: lines.join('\n'), buttons });
  }

  private customerCancel(c: Customer, code: string) {
    const o = this.store.getOrder(code);
    if (!o || o.phone !== c.phone) return this.menu(c, 'I could not find that order.');
    if (!CANCELLABLE.includes(o.status)) {
      return this.menu(c, `Order *#${o.code}* can't be cancelled here because it is already ${this.label(o.status).toLowerCase()}. Please call the shop.`);
    }
    o.status = 'cancelled';
    o.updatedAt = this.now.toISOString();
    o.history.push({ status: 'cancelled', at: o.updatedAt, by: 'customer' });
    this.store.saveOrder(o);
    this.menu(c, `Order *#${o.code}* is cancelled. 👍`);
    for (const p of this.s.ownerPhones) this.send(p, { type: 'text', text: `❌ ${o.customerName} cancelled order #${o.code} (${o.serviceName}).` });
    if (o.fulfilment === 'pickup' && this.tpl.riderSteps.length) for (const p of this.s.riderPhones) this.send(p, { type: 'text', text: `❌ #${o.code} is cancelled. No need to go.` });
  }

  private priceList(c: Customer) {
    c.state = 'idle';
    const lines = this.services().map((sv) => `• ${sv.name}: ${priceText(sv.price, sv.unit)}`);
    this.send(c.phone, {
      type: 'buttons',
      text: `*${this.s.name} price list*\n\n${lines.join('\n')}\n\n${this.tpl.priceNote}`,
      buttons: [btn('menu:book', this.tpl.bookButton), btn('menu:main', 'Main menu')],
    });
  }

  // ---------- owner and delivery staff ----------
  private nextSteps(o: Order, role: 'owner' | 'rider'): string[] {
    if (role === 'owner') return nextStatuses(this.tpl, o);
    const pipe = this.pipeline(o);
    const i = pipe.indexOf(o.status);
    if (i < 0 || i === pipe.length - 1) return [];
    return this.tpl.riderSteps.includes(pipe[i + 1]) ? [pipe[i + 1]] : [];
  }

  private ownerButtons(o: Order, role: 'owner' | 'rider'): Button[] {
    const b = this.nextSteps(o, role).map((st) => btn(`o:${o.code}:${st}`, this.tpl.ownerActions[st] || this.label(st)));
    if (role === 'owner' && CANCELLABLE.includes(o.status)) b.push(btn(`o:${o.code}:cancelled`, 'Cancel order'));
    return b.slice(0, 3);
  }

  private orderDetails(o: Order) {
    const head = o.items
      ? `*#${o.code}* · ${o.items.length} ${o.items.length === 1 ? 'item' : 'items'} · ${rupees(o.unitPrice)}\n${o.items.map((i) => `• ${i.name} × ${this.qtyText(i.qty, i.unit)}`).join('\n')}`
      : `*#${o.code}* · ${o.serviceName} (${priceText(o.unitPrice, o.unit)})`;
    const where = o.fulfilment === 'pickup'
      ? `🛵 ${this.tpl.fulfilment.pickup.label}: ${o.slotLabel || 'not set'}\n📍 ${o.address}`
      : `🏪 ${this.tpl.fulfilment.store.ownerLine}${o.slotLabel ? `\n🗓 ${o.slotLabel}` : ''}`;
    return [head, `👤 ${o.customerName} · ${displayPhone(o.phone)}`, where, `Status: *${this.label(o.status)}*${o.amount !== null ? ` · ${rupees(o.amount)}` : ''}`].join('\n');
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

  private statusWordFor(st: string) {
    return Object.keys(this.tpl.statusWords).find((w) => this.tpl.statusWords[w] === st) || st;
  }

  private staffHelp(phone: string, role: 'owner' | 'rider') {
    const ex = `${this.tpl.orderPrefix}1001`;
    if (role === 'rider') {
      const words = this.tpl.riderSteps.map((st) => `• *${ex} ${this.statusWordFor(st)}*: mark ${this.label(st).toLowerCase()}`);
      this.send(phone, {
        type: 'buttons',
        text: `🛵 ${this.tpl.staffLabel} mode for *${this.s.name}*\n\n• *orders*: your tasks\n${words.join('\n')}`,
        buttons: [btn('o:orders', 'My tasks')],
      });
      return;
    }
    const bill = this.tpl.billAt ? `\n• *${ex} ${this.statusWordFor(this.tpl.billAt)} 180*: update status and bill` : '';
    const svc = this.services()[0];
    const words = Object.keys(this.tpl.statusWords).filter((w) => !w.includes('_')).slice(0, 10).join(', ');
    this.send(phone, {
      type: 'buttons',
      text: `👋 Owner mode for *${this.s.name}*\n\n• *orders*: open orders\n• *${ex}*: open one order${bill}\n• *prices*: see prices\n• *price ${(svc?.synonyms?.[0] || svc?.name || 'item').toLowerCase()} 12*: change a price\n• *reply 9876543210 message*: message a customer\n\nStatus words: ${words}`,
      buttons: [btn('o:orders', 'Open orders')],
    });
  }

  private openOrders(role: 'owner' | 'rider') {
    const all = this.store.listOrders({ activeOnly: true });
    return role === 'rider' ? all.filter((o) => o.fulfilment === 'pickup' && this.nextSteps(o, 'rider').length > 0) : all;
  }

  private handleStaff(phone: string, msg: InMessage, role: 'owner' | 'rider') {
    const me = this.customer(phone);
    me.lastInboundAt = this.now.toISOString();
    if (!me.name) me.name = role === 'owner' ? 'Owner' : this.tpl.staffLabel;
    const text = msg.type === 'text' ? msg.text.trim() : '';

    if (msg.type === 'button') {
      const parts = msg.id.split(':');
      if (parts[0] === 'o' && parts[1] === 'orders') this.listOpen(phone, role);
      else if (parts[0] === 'o' && parts.length === 3) {
        const o = this.store.getOrder(parts[1]);
        if (!o) this.send(phone, { type: 'text', text: 'Order not found.' });
        else if (parts[2] === 'view') this.send(phone, role === 'owner' ? this.ownerCard(o, '📋 Order') : this.riderCard(o, '📋 Task'));
        else if (parts[2] === 'skip' && this.tpl.billAt) this.applyStatus(o, this.tpl.billAt, null, role, phone);
        else this.staffSet(me, o, parts[2], null, role);
      } else this.staffHelp(phone, role);
      this.store.saveCustomer(me);
      return;
    }

    if (me.state === 'await_amount' && me.ctx.code && this.tpl.billAt) {
      const n = Number(text.replace(/[₹,\s]|rs\.?/gi, ''));
      const o = this.store.getOrder(me.ctx.code);
      me.state = 'idle';
      me.ctx = {};
      if (o && Number.isFinite(n) && n > 0) { this.applyStatus(o, this.tpl.billAt, Math.round(n), role, phone); this.store.saveCustomer(me); return; }
      if (o && /^skip$/i.test(text)) { this.applyStatus(o, this.tpl.billAt, null, role, phone); this.store.saveCustomer(me); return; }
    }

    let m: RegExpMatchArray | null;
    if (!text || GREETING.test(text) || /^help$/i.test(text)) this.staffHelp(phone, role);
    else if (/^(orders|open|today|tasks|list)$/i.test(text)) this.listOpen(phone, role);
    else if (role === 'owner' && /^prices?$/i.test(text)) {
      this.send(phone, { type: 'text', text: this.services().map((sv) => `• ${sv.name} (${sv.code}): ${priceText(sv.price, sv.unit)}`).join('\n') });
    } else if (role === 'owner' && (m = text.match(/^price\s+(.+?)\s+(\d+)$/i))) {
      const sv = this.matchService(m[1]) || this.services().find((x) => x.code.toLowerCase() === m![1].toLowerCase()) || null;
      if (!sv) this.send(phone, { type: 'text', text: `I couldn't find a service called "${m[1]}". Type *prices* to see the list.` });
      else {
        sv.price = Number(m[2]);
        this.store.saveService(sv);
        this.send(phone, { type: 'text', text: `✅ ${sv.name} is now ${priceText(sv.price, sv.unit)}.` });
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
        if (!word) this.send(phone, { type: 'text', text: `I don't know the status "${m[2]}". Use: ${Object.keys(this.tpl.statusWords).filter((w) => !w.includes('_')).slice(0, 10).join(', ')}.` });
        else this.staffSet(me, o, word, m[3] ? Number(m[3]) : null, role, true);
      }
    } else this.staffHelp(phone, role);
    this.store.saveCustomer(me);
  }

  private listOpen(phone: string, role: 'owner' | 'rider') {
    const list = this.openOrders(role);
    if (!list.length) { this.send(phone, { type: 'text', text: role === 'owner' ? 'No open orders right now. 🎉' : 'No tasks for you right now.' }); return; }
    this.send(phone, {
      type: 'list',
      text: `${list.length} open ${list.length === 1 ? 'order' : 'orders'}. Tap one to update it.`,
      button: 'Open orders',
      rows: list.slice(0, 10).map((o) => row(`o:${o.code}:view`, `#${o.code} · ${o.customerName}`, `${o.serviceName} · ${this.label(o.status)}${o.fulfilment === 'pickup' ? ` · ${this.tpl.fulfilment.pickup.label.toLowerCase()}` : ''}`)),
    });
  }

  /** A staff member asked for a status. "done" means the last step of that order's pipeline. */
  private staffSet(me: Customer, o: Order, wanted: string, amount: number | null, role: 'owner' | 'rider', typed = false) {
    const pipe = this.pipeline(o);
    let status = wanted;
    if (status === 'done' || (!pipe.includes(status) && status !== 'cancelled' && FINAL.includes(status))) status = pipe[pipe.length - 1];
    if (role === 'rider' && !this.tpl.riderSteps.includes(status)) {
      this.send(me.phone, { type: 'text', text: `You can mark orders as ${this.tpl.riderSteps.map((st) => this.label(st).toLowerCase()).join(', ') || 'nothing yet'}.` });
      return;
    }
    if (status === this.tpl.billAt && amount === null && o.amount === null && !typed && role === 'owner') {
      me.state = 'await_amount';
      me.ctx = { code: o.code };
      this.send(me.phone, {
        type: 'buttons',
        text: `What's the final bill for *#${o.code}*? Type the amount, for example *180*.\nPia will send it to ${o.customerName} with the ${this.label(status).toLowerCase()} message.`,
        buttons: [btn(`o:${o.code}:skip`, 'Skip amount')],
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
    const ok = status === 'cancelled' ? !FINAL.includes(o.status) : to > from && from >= 0;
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
    const amountLine = o.amount !== null && this.tpl.amountOn.includes(status)
      ? `\n💰 Amount: ${rupees(o.amount)}${this.s.upiId ? `\nPay by UPI to *${this.s.upiId}* or in cash.` : ''}`
      : '';
    const tpl = this.tpl.customerUpdates[`${status}_${o.fulfilment}`] || this.tpl.customerUpdates[status];
    if (tpl) {
      this.send(o.phone, {
        type: 'text',
        text: this.fill(tpl, {
          code: o.code, name: firstName(c?.name || o.customerName), shop: this.s.name, address: this.s.address, hours: this.s.hours,
          slot: o.slotLabel || '', amount: amountLine,
          review: this.s.reviewUrl ? `\n\n⭐ Happy with our service? Please leave us a review: ${this.s.reviewUrl}` : '',
        }),
      });
    }
    if (actor) {
      const card = this.s.ownerPhones.includes(actor) ? this.ownerCard(o, `✅ Updated #${o.code}`) : this.riderCard(o, `✅ Updated #${o.code}`);
      this.send(actor, card);
    }
    for (const p of this.s.ownerPhones) if (p !== actor) this.send(p, { type: 'text', text: `ℹ️ #${o.code} is now *${this.label(status)}* (by ${by}).` });
    if (o.fulfilment === 'pickup' && this.tpl.riderSteps.length) {
      for (const p of this.s.riderPhones) {
        if (p === actor) continue;
        if (this.tpl.riderNotices[status]) this.send(p, this.riderCard(o, this.tpl.riderNotices[status]));
        if (status === 'cancelled') this.send(p, { type: 'text', text: `❌ #${o.code} is cancelled.` });
      }
    }
  }
}
