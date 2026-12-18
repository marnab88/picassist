'use client';

/** What the owner page reads and changes: the demo shop in this browser, or the real Laravel API. */
import { API_URL, DEMO_MODE } from '../api';
import { getToken } from '../session';
import { demo } from './demo';
import type { Order, Service, ShopSettings } from './types';

export type ShopCustomer = { phone: string; name: string | null; address: string | null; orders: number; lastSeen: string | null };
export type ShopState = { settings: ShopSettings; services: Service[]; orders: Order[]; customers: ShopCustomer[]; connected: boolean };

export interface ShopBackend {
  demo: boolean;
  load(): Promise<ShopState>;
  saveSettings(patch: Partial<ShopSettings>): Promise<void>;
  saveServices(list: Service[]): Promise<void>;
  setStatus(code: string, status: string, amount: number | null): Promise<void>;
  message(phone: string, text: string): Promise<void>;
  subscribe(cb: () => void): () => void;
}

let started = false;

const demoBackend: ShopBackend = {
  demo: true,
  async load() {
    if (!started) { demo.init(); started = true; }
    const d = demo.load();
    const staff = [...d.settings.ownerPhones, ...d.settings.riderPhones];
    const orders = Object.values(d.orders).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const customers = Object.values(d.customers)
      .filter((c) => !staff.includes(c.phone))
      .map((c) => ({ phone: c.phone, name: c.name, address: c.address, orders: orders.filter((o) => o.phone === c.phone).length, lastSeen: c.lastInboundAt }))
      .sort((a, b) => ((a.lastSeen || '') < (b.lastSeen || '') ? 1 : -1));
    return { settings: d.settings, services: d.services, orders, customers, connected: false };
  },
  async saveSettings(p) { demo.saveSettings(p); },
  async saveServices(list) { demo.saveServices(list); },
  async setStatus(code, status, amount) { demo.ownerUpdate(code, status, amount); },
  async message(phone, text) { demo.ownerMessage(phone, text); },
  subscribe: (cb) => demo.subscribe(cb),
};

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken();
  if (!token) throw new Error('Please log in to manage your shop.');
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || `Request failed (${res.status})`);
  return json.data as T;
}

const apiBackend: ShopBackend = {
  demo: false,
  async load() {
    const [shop, orders, customers] = await Promise.all([
      call<{ settings: ShopSettings; services: Service[]; connected: boolean }>('GET', '/shop'),
      call<Order[]>('GET', '/shop/orders?scope=all'),
      call<ShopCustomer[]>('GET', '/shop/customers'),
    ]);
    return { ...shop, orders, customers };
  },
  async saveSettings(p) { await call('PUT', '/shop/settings', p); },
  async saveServices(list) { await call('PUT', '/shop/services', { services: list }); },
  async setStatus(code, status, amount) { await call('POST', `/shop/orders/${encodeURIComponent(code)}/status`, { status, amount }); },
  async message(phone, text) { await call('POST', '/shop/messages', { phone, text }); },
  subscribe(cb) {
    const t = setInterval(cb, 15000); // new WhatsApp orders show up without a refresh
    return () => clearInterval(t);
  },
};

export function shopBackend(): ShopBackend {
  return DEMO_MODE ? demoBackend : apiBackend;
}
