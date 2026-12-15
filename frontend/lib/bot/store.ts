import laundry from './templates/laundry.json';
import type { BotStore, Customer, InMessage, Order, OutMessage, Service, ShopSettings, Template } from './types';

export const TEMPLATES: Record<string, Template> = { laundry: laundry as unknown as Template };

export type ThreadItem = { dir: 'in' | 'out'; at: string; in?: InMessage; inTitle?: string; out?: OutMessage };

export type BotData = {
  settings: ShopSettings;
  services: Service[];
  customers: Record<string, Customer>;
  orders: Record<string, Order>;
  seq: number;
  threads: Record<string, ThreadItem[]>; // simulator only: every message per phone
};

const DONE = ['delivered', 'collected', 'cancelled'];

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
      .filter((o) => (!f.phone || o.phone === f.phone) && (!f.activeOnly || !DONE.includes(o.status)))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.code.localeCompare(a.code)))
      .map((o) => JSON.parse(JSON.stringify(o)) as Order);
  }
  nextOrderNumber() { return ++this.data.seq; }
}

/** Default shop used by the simulator and the owner page in demo mode. */
export function demoData(now = new Date()): BotData {
  const tpl = TEMPLATES.laundry;
  const ago = (h: number) => new Date(now.getTime() - h * 3600000).toISOString();
  const settings: ShopSettings = {
    name: 'Sparkle Laundry',
    template: 'laundry',
    address: 'Shop 4, Main Road, near Bus Stand, Cuttack',
    mapsUrl: 'https://maps.google.com/?q=Bus+Stand+Cuttack',
    hours: '8 am to 9 pm, Monday to Saturday',
    upiId: 'sparklelaundry@upi',
    reviewUrl: 'https://g.page/r/sparkle-laundry/review',
    ownerPhones: ['919000000001'],
    riderPhones: ['919000000002'],
    pickupSlots: ['09:00-11:00', '13:00-15:00', '17:00-19:00'],
    closedDays: [0],
    utcOffsetMinutes: 330,
    pickupEnabled: true,
    storeEnabled: true,
  };
  const services = tpl.services.map(({ synonyms, ...s }) => ({ ...s, synonyms, active: true }));
  const priya: Customer = {
    phone: '919811100002', name: 'Priya Das', address: 'Flat 2B, Lake View Apartments, College Square, Cuttack', lat: null, lng: null,
    state: 'idle', ctx: {}, lastOrderCode: 'L1001', createdAt: ago(24 * 20), lastInboundAt: ago(24 * 6),
  };
  const done: Order = {
    code: 'L1001', phone: priya.phone, customerName: 'Priya Das', serviceCode: 'WASH_IRON', serviceName: 'Wash & iron', unit: 'kg', unitPrice: 60,
    fulfilment: 'pickup', address: priya.address, slotLabel: 'Mon, 5–7 pm', status: 'delivered', amount: 240,
    createdAt: ago(24 * 7), updatedAt: ago(24 * 5),
    history: ['placed', 'picked_up', 'in_process', 'ready', 'out_for_delivery', 'delivered'].map((st, i) => ({ status: st, at: ago(24 * 7 - i * 8), by: i ? 'owner' : 'customer' })),
  };
  return { settings, services, customers: { [priya.phone]: priya }, orders: { L1001: done }, seq: 1001, threads: {} };
}
