'use client';

/**
 * The browser-only demo shop: the real bot engine running on data kept in localStorage.
 * The WhatsApp simulator and the owner page share it, so a tap on "Mark ready" in one tab
 * shows up as a WhatsApp message in the other.
 */
import { BotEngine, normalizePhone } from './engine';
import { MemoryStore, TEMPLATES, demoData, type BotData, type ThreadItem } from './store';
import type { InMessage, Order, Outgoing, Service, ShopSettings } from './types';

const KEY = 'picassist_bot_demo_v1';
const EVENT = 'picassist-bot-demo';

function read(): BotData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as BotData;
  } catch { /* storage blocked or broken */ }
  return demoData();
}

function write(d: BotData) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(EVENT));
}

function withEngine<T>(fn: (eng: BotEngine, store: MemoryStore) => T): { result: T; data: BotData } {
  const data = read();
  const store = new MemoryStore(data);
  const eng = new BotEngine(store, TEMPLATES[data.settings.template] || TEMPLATES.laundry, new Date());
  const result = fn(eng, store);
  return { result, data: store.data };
}

function appendOut(d: BotData, outs: Outgoing[]) {
  const at = new Date().toISOString();
  for (const o of outs) (d.threads[o.to] ||= []).push({ dir: 'out', at, out: o.message });
}

export const demo = {
  load: read,

  subscribe(cb: () => void) {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener(EVENT, cb);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener(EVENT, cb); };
  },

  reset() { write(demoData()); },

  /** A message typed or tapped in the simulator. Replies appear after a short "typing" pause. */
  send(phoneRaw: string, msg: InMessage, title?: string): Promise<void> {
    const phone = normalizePhone(phoneRaw);
    const { result: outs, data } = withEngine((eng) => eng.handle(phone, msg));
    (data.threads[phone] ||= []).push({ dir: 'in', at: new Date().toISOString(), in: msg, inTitle: title });
    write(data);
    return new Promise((resolve) => {
      setTimeout(() => {
        const d = read();
        appendOut(d, outs);
        write(d);
        resolve();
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
