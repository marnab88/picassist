'use client';

/**
 * The browser-only demo shops: the real bot engine running on data kept in localStorage,
 * one shop per business type. The WhatsApp simulator and the owner page share them, so a tap
 * on "Mark ready" in one tab shows up as a WhatsApp message in the other.
 */
import { BotEngine, normalizePhone } from './engine';
import { MemoryStore, TEMPLATES, demoData, type BotData, type ThreadItem } from './store';
import type { InMessage, Order, Outgoing, Service, ShopSettings } from './types';

const PREFIX = 'picassist_bot_demo_v2_';
const ACTIVE = 'picassist_bot_demo_shop';
const EVENT = 'picassist-bot-demo';

export const BUSINESS_TYPES = ['laundry', 'grocery', 'vegetables', 'salon', 'gym', 'other'] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

let current: BusinessType = 'laundry';

function key() { return PREFIX + current; }

function read(): BotData {
  try {
    const raw = localStorage.getItem(key());
    if (raw) return JSON.parse(raw) as BotData;
  } catch { /* storage blocked or broken */ }
  return demoData(current);
}

function write(d: BotData) {
  try { localStorage.setItem(key(), JSON.stringify(d)); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(EVENT));
}

function withEngine<T>(fn: (eng: BotEngine) => T): { result: T; data: BotData } {
  const data = read();
  const store = new MemoryStore(data);
  const eng = new BotEngine(store, TEMPLATES[data.settings.template] || TEMPLATES.laundry, new Date());
  const result = fn(eng);
  return { result, data: store.data };
}

function appendOut(d: BotData, outs: Outgoing[]) {
  const at = new Date().toISOString();
  for (const o of outs) (d.threads[o.to] ||= []).push({ dir: 'out', at, out: o.message });
}

export const demo = {
  /** Which demo shop is in use: from ?shop= in the address, else the last one picked. */
  init(): BusinessType {
    let pick: string | null = null;
    try { pick = new URLSearchParams(window.location.search).get('shop') || localStorage.getItem(ACTIVE); } catch { /* ignore */ }
    current = (BUSINESS_TYPES as readonly string[]).includes(pick || '') ? (pick as BusinessType) : 'laundry';
    return current;
  },

  shop(): BusinessType { return current; },

  setShop(t: BusinessType) {
    current = t;
    try { localStorage.setItem(ACTIVE, t); } catch { /* ignore */ }
    window.dispatchEvent(new Event(EVENT));
  },

  load: read,

  subscribe(cb: () => void) {
    const onStorage = (e: StorageEvent) => { if (e.key === key() || e.key === ACTIVE) cb(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener(EVENT, cb);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener(EVENT, cb); };
  },

  reset() { write(demoData(current)); },

  /** A message typed or tapped in the simulator. Replies appear after a short "typing" pause. */
  send(phoneRaw: string, msg: InMessage, title?: string): Promise<Outgoing[]> {
    const phone = normalizePhone(phoneRaw);
    const shopAtSend = current;
    const { result: outs, data } = withEngine((eng) => eng.handle(phone, msg));
    (data.threads[phone] ||= []).push({ dir: 'in', at: new Date().toISOString(), in: msg, inTitle: title });
    write(data);
    return new Promise((resolve) => {
      setTimeout(() => {
        if (current !== shopAtSend) { resolve([]); return; }
        const d = read();
        appendOut(d, outs);
        write(d);
        resolve(outs);
      }, 650);
    });
  },

  ownerUpdate(code: string, status: string, amount: number | null) {
    const { result: outs, data } = withEngine((eng) => eng.ownerUpdate(code, status, amount));
    appendOut(data, outs);
    write(data);
  },

  ownerMessage(phone: string, text: string) {
    const { result: outs, data } = withEngine((eng) => eng.ownerMessage(phone, text));
    appendOut(data, outs);
    write(data);
  },

  saveSettings(patch: Partial<ShopSettings>) {
    const d = read();
    d.settings = { ...d.settings, ...patch };
    write(d);
  },

  saveServices(list: Service[]) {
    const d = read();
    d.services = list;
    write(d);
  },

  /** A phone number for a brand-new demo customer. */
  newCustomerPhone(): string {
    const d = read();
    let n = 0;
    let p = '';
    do { n++; p = `9198765${String(100000 + n).slice(1)}`; } while (d.customers[p] || d.threads[p]);
    return p;
  },
};

export type { BotData, ThreadItem, Order };
