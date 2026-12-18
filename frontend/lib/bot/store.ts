import laundry from './templates/laundry.json';
import grocery from './templates/grocery.json';
import vegetables from './templates/vegetables.json';
import salon from './templates/salon.json';
import gym from './templates/gym.json';
import other from './templates/other.json';
import type { BotStore, Customer, InMessage, Order, OutMessage, Service, ShopSettings, Template } from './types';

export const TEMPLATES: Record<string, Template> = {
  laundry: laundry as unknown as Template,
  grocery: grocery as unknown as Template,
  vegetables: vegetables as unknown as Template,
  salon: salon as unknown as Template,
  gym: gym as unknown as Template,
  other: other as unknown as Template,
};

export type ThreadItem = { dir: 'in' | 'out'; at: string; in?: InMessage; inTitle?: string; out?: OutMessage };

export type BotData = {
  settings: ShopSettings;
  services: Service[];
  customers: Record<string, Customer>;
  orders: Record<string, Order>;
  seq: number;
  threads: Record<string, ThreadItem[]>; // simulator only: every message per phone
};

const FINAL = ['delivered', 'collected', 'completed', 'cancelled'];

/** Keeps everything in one plain object. Used by tests, and by the browser demo (saved to localStorage). */
export class MemoryStore implements BotStore {
  constructor(public data: BotData) {}
  getSettings() { return this.data.settings; }
  listServices() { return this.data.services.map((s) => ({ ...s })); }
  saveService(s: Service) {
    const i = this.data.services.findIndex((x) => x.code === s.code);
    if (i >= 0) this.data.services[i] = { ...s }; else this.data.services.push({ ...s });
  }
  getCustomer(phone: string) {
    const c = this.data.customers[phone];
    return c ? JSON.parse(JSON.stringify(c)) as Customer : null;
  }
  saveCustomer(c: Customer) { this.data.customers[c.phone] = JSON.parse(JSON.stringify(c)); }
  getOrder(code: string) {
    const o = this.data.orders[code];
    return o ? JSON.parse(JSON.stringify(o)) as Order : null;
  }
  saveOrder(o: Order) { this.data.orders[o.code] = JSON.parse(JSON.stringify(o)); }
  listOrders(f: { phone?: string; activeOnly?: boolean }) {
    return Object.values(this.data.orders)
      .filter((o) => (!f.phone || o.phone === f.phone) && (!f.activeOnly || !FINAL.includes(o.status)))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.code.localeCompare(a.code)))
      .map((o) => JSON.parse(JSON.stringify(o)) as Order);
  }
  nextOrderNumber() { return ++this.data.seq; }
}

export const OWNER_PHONE = '919000000001';
export const STAFF_PHONE = '919000000002';
export const RETURNING_PHONE = '919811100002';

type ShopSeed = {
  name: string; address: string; hours: string; upiId: string; slots: string[]; closedDays: number[];
  staff: boolean; past: { fulfilment: 'store' | 'pickup'; service?: string; items?: [string, number][]; slot?: string; amount?: number };
};

const SHOPS: Record<string, ShopSeed> = {
  laundry: {
    name: 'Sparkle Laundry', address: 'Shop 4, Main Road, near Bus Stand, Cuttack', hours: '8 am to 9 pm, Monday to Saturday', upiId: 'sparklelaundry@upi',
    slots: ['09:00-11:00', '13:00-15:00', '17:00-19:00'], closedDays: [0], staff: true,
    past: { fulfilment: 'pickup', service: 'WASH_IRON', slot: 'Mon, 5–7 pm', amount: 240 },
  },
  grocery: {
    name: 'Fresh Basket Kirana', address: 'Plot 12, Link Road, Cuttack', hours: '7 am to 10 pm, every day', upiId: 'freshbasket@upi',
    slots: ['08:00-10:00', '12:00-14:00', '18:00-20:00'], closedDays: [], staff: true,
    past: { fulfilment: 'pickup', items: [['ATTA', 1], ['MILK', 4], ['EGGS', 1]], slot: 'Mon, 6–8 pm' },
  },
  vegetables: {
    name: 'Green Leaf Sabzi', address: 'Stall 7, Chhatra Bazaar, Cuttack', hours: '6 am to 9 pm, every day', upiId: 'greenleaf@upi',
    slots: ['07:00-09:00', '11:00-13:00', '17:00-19:00'], closedDays: [], staff: true,
    past: { fulfilment: 'pickup', items: [['TOMATO', 2], ['ONION', 2], ['POTATO', 3]], slot: 'Mon, 7–9 am' },
  },
  salon: {
    name: 'Glow Unisex Salon', address: '1st floor, City Centre Mall, Cuttack', hours: '10 am to 8 pm, Tuesday to Sunday', upiId: 'glowsalon@upi',
    slots: ['10:00-11:00', '11:00-12:00', '12:00-13:00', '15:00-16:00', '17:00-18:00', '19:00-20:00'], closedDays: [1], staff: true,
    past: { fulfilment: 'store', service: 'HAIRCUT_W', slot: 'Sat, 5–6 pm', amount: 500 },
  },
  gym: {
    name: 'Iron Core Fitness', address: '2nd floor, Bajrakabati Road, Cuttack', hours: '5:30 am to 10 pm, Monday to Saturday', upiId: 'ironcore@upi',
    slots: ['06:00-07:00', '07:00-08:00', '08:00-09:00', '17:00-18:00', '18:00-19:00', '19:00-20:00'], closedDays: [0], staff: false,
    past: { fulfilment: 'store', service: 'TRIAL', slot: 'Mon, 7–8 am', amount: 0 },
  },
  other: {
    name: 'Your Business', address: 'Main Market, Cuttack', hours: '9 am to 8 pm, Monday to Saturday', upiId: 'yourbusiness@upi',
    slots: ['10:00-11:00', '12:00-13:00', '15:00-16:00', '17:00-18:00', '19:00-20:00'], closedDays: [0], staff: true,
    past: { fulfilment: 'store', service: 'STANDARD', slot: 'Sat, 5–6 pm', amount: 499 },
  },
};

/** The demo shop for a business type, used by the simulator and the owner page in demo mode. */
export function demoData(template = 'laundry', now = new Date()): BotData {
  const tpl = TEMPLATES[template] || TEMPLATES.laundry;
  const seed = SHOPS[tpl.key];
  const ago = (h: number) => new Date(now.getTime() - h * 3600000).toISOString();
  const settings: ShopSettings = {
    name: seed.name,
    template: tpl.key,
    address: seed.address,
    mapsUrl: `https://maps.google.com/?q=${encodeURIComponent(seed.address)}`,
    hours: seed.hours,
    upiId: seed.upiId,
    reviewUrl: `https://g.page/r/${tpl.key}-demo/review`,
    ownerPhones: [OWNER_PHONE],
    riderPhones: seed.staff ? [STAFF_PHONE] : [],
    pickupSlots: seed.slots,
    closedDays: seed.closedDays,
    utcOffsetMinutes: 330,
    pickupEnabled: true,
    storeEnabled: true,
  };
  const services = tpl.services.map((s) => ({ ...s, active: true }));
  const prefix = tpl.orderPrefix;
  const pipe = tpl.pipelines[seed.past.fulfilment];
  const priya: Customer = {
    phone: RETURNING_PHONE, name: 'Priya Das', address: 'Flat 2B, Lake View Apartments, College Square, Cuttack', lat: null, lng: null,
    state: 'idle', ctx: {}, lastOrderCode: `${prefix}1001`, createdAt: ago(24 * 20), lastInboundAt: ago(24 * 6),
  };
  const sv = services.find((s) => s.code === seed.past.service);
  const items = seed.past.items?.map(([code, qty]) => {
    const s = services.find((x) => x.code === code)!;
    return { code, name: s.name, unit: s.unit, price: s.price, qty };
  });
  const total = items ? items.reduce((t, i) => t + i.price * i.qty, 0) : 0;
  const past: Order = {
    code: `${prefix}1001`, phone: priya.phone, customerName: 'Priya Das',
    serviceCode: items ? 'CART' : sv!.code, serviceName: items ? items.map((i) => `${i.name} × ${i.qty}`).join(', ') : sv!.name,
    unit: items ? '' : sv!.unit, unitPrice: items ? total : sv!.price,
    fulfilment: seed.past.fulfilment, address: seed.past.fulfilment === 'pickup' ? priya.address : null, slotLabel: seed.past.slot || null,
    status: pipe[pipe.length - 1], amount: items ? total : seed.past.amount ?? null,
    createdAt: ago(24 * 7), updatedAt: ago(24 * 5),
    history: pipe.map((st, i) => ({ status: st, at: ago(24 * 7 - i * 8), by: i ? 'owner' : 'customer' })),
  };
  if (items) past.items = items;
  return { settings, services, customers: { [priya.phone]: priya }, orders: { [past.code]: past }, seq: 1001, threads: {} };
}
