'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Pia from '../Pia';
import { C, Icon, Label, btn, input } from '../dashboard/ui';
import { displayPhone, isFinal, nextStatuses, priceText } from '@/lib/bot/engine';
import { BIZ } from './BizIcons';
import { shopBackend, type ShopState } from '@/lib/bot/shop';
import { TEMPLATES } from '@/lib/bot/store';
import type { Order, Service, ShopSettings } from '@/lib/bot/types';

type Tab = 'orders' | 'prices' | 'customers' | 'shop';
const STATUS_COL: Record<string, string> = {
  placed: '#F5A524', picked_up: '#60A5FA', received: '#60A5FA', confirmed: '#60A5FA', in_process: '#C084FC', packed: '#C084FC',
  ready: '#34D399', on_the_way: '#22D3EE', out_for_delivery: '#22D3EE', delivered: '#8C92B5', collected: '#8C92B5', completed: '#8C92B5', cancelled: '#F87171',
};
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function OwnerApp() {
  const backend = useMemo(() => shopBackend(), []);
  const [state, setState] = useState<ShopState | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('orders');
  const [note, setNote] = useState('');

  const load = useCallback(() => {
    backend.load().then((s) => { setState(s); setError(''); }).catch((e: Error) => setError(e.message));
  }, [backend]);
  useEffect(() => { load(); return backend.subscribe(load); }, [backend, load]);

  const toast = (m: string) => { setNote(m); setTimeout(() => setNote(''), 2600); };
  const act = async (fn: () => Promise<void>, msg: string) => {
    try { await fn(); toast(msg); load(); } catch (e) { toast((e as Error).message); }
  };

  if (error && !state) {
    return (
      <div className="page-dark" style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'var(--font-jakarta), system-ui, sans-serif' }}>
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
          <Pia mood="thinking" size={110} />
          <p style={{ margin: 0, color: C.mute }}>{error}</p>
          <a href="/login" style={{ ...btn('primary') }}>Log in</a>
        </div>
      </div>
    );
  }
  if (!state) {
    return <div className="page-dark" style={{ minHeight: '100vh', background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div className="su-float"><Pia mood="thinking" size={110} /></div></div>;
  }

  const open = state.orders.filter((o) => !isFinal(o.status));
  const tplKey = (state.settings.template in BIZ ? state.settings.template : 'laundry') as keyof typeof BIZ;
  const Biz = BIZ[tplKey];

  return (
    <div className="page-dark owner-app" style={{ minHeight: '100vh', background: C.bg, color: C.text, fontFamily: "var(--font-jakarta), 'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 10, background: 'rgba(13,19,48,0.95)', borderBottom: `1px solid ${C.line}`, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ width: 44, height: 44, borderRadius: 14, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 0 3px ${Biz.color}55` }}><Biz.Icon size={36} /></span>
        <span style={{ flex: 1, minWidth: 0, lineHeight: 1.3 }}>
          <strong style={{ display: 'block', fontSize: 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{state.settings.name}</strong>
          <span style={{ fontSize: 12.5, color: C.dim }}>{open.length} open {open.length === 1 ? 'order' : 'orders'} · {backend.demo ? 'demo shop' : state.connected ? 'WhatsApp connected' : 'WhatsApp not connected'}</span>
        </span>
        {backend.demo && <a href={`/demo/whatsapp?shop=${tplKey}`} target="_blank" rel="noopener" style={{ ...btn('soft'), padding: '8px 12px', fontSize: 12.5 }}>Simulator ↗</a>}
      </header>

      {backend.demo && (
        <div style={{ margin: '14px 16px 0', fontSize: 13, color: C.soft, background: 'rgba(245,165,36,0.1)', border: '1px solid rgba(245,165,36,0.4)', borderRadius: 14, padding: '10px 14px', lineHeight: 1.5 }}>
          Demo shop: changes stay in this browser. Open the <a href={`/demo/whatsapp?shop=${tplKey}`} target="_blank" rel="noopener" style={{ color: C.saffron, fontWeight: 700 }}>WhatsApp simulator</a> in another tab to place orders as a customer and see your updates arrive.
        </div>
      )}

      <main style={{ padding: '16px 16px 110px', maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {tab === 'orders' && <Orders state={state} act={act} backend={backend} />}
        {tab === 'prices' && <Prices state={state} act={act} backend={backend} />}
        {tab === 'customers' && <Customers state={state} act={act} backend={backend} />}
        {tab === 'shop' && <Shop state={state} act={act} backend={backend} />}
      </main>

      <nav className="owner-tabs" aria-label="Owner page">
        {([['orders', 'Orders', 'inbox'], ['prices', 'Prices', 'rupee'], ['customers', 'Customers', 'users'], ['shop', 'Shop', 'settings']] as [Tab, string, string][]).map(([t, label, icon]) => (
          <button key={t} type="button" onClick={() => { setTab(t); window.scrollTo({ top: 0 }); }} aria-current={tab === t ? 'page' : undefined} style={{ color: tab === t ? C.saffron : C.mute }}>
            <span style={{ position: 'relative' }}>
              <Icon name={icon} size={21} />
              {t === 'orders' && open.length > 0 && <span style={{ position: 'absolute', top: -6, right: -10, background: C.red, color: '#fff', fontSize: 10, fontWeight: 800, borderRadius: 999, padding: '1px 5px' }}>{open.length}</span>}
            </span>
            {label}
          </button>
        ))}
      </nav>

      {note && (
        <div role="status" style={{ position: 'fixed', bottom: 84, left: '50%', transform: 'translateX(-50%)', zIndex: 30, background: '#fff', color: '#0B1028', fontWeight: 700, fontSize: 14, borderRadius: 999, padding: '11px 18px', boxShadow: '0 12px 40px rgba(0,0,0,0.4)', maxWidth: '90vw' }}>{note}</div>
      )}
    </div>
  );
}

type SectionProps = { state: ShopState; act: (fn: () => Promise<void>, msg: string) => Promise<void>; backend: ReturnType<typeof shopBackend> };

function Orders({ state, act, backend }: SectionProps) {
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');
  const list = state.orders.filter((o) => filter === 'all' || (filter === 'open' ? !isFinal(o.status) : isFinal(o.status)));
  return (
    <>
      <div style={{ display: 'flex', gap: 8 }}>
        {(['open', 'done', 'all'] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} style={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, borderRadius: 999, padding: '7px 14px', cursor: 'pointer', border: `1.5px solid ${filter === f ? C.saffron : C.line}`, background: filter === f ? C.saffron : 'transparent', color: filter === f ? '#0B1028' : C.soft }}>
            {f === 'open' ? 'Open' : f === 'done' ? 'Done' : 'All'}
          </button>
        ))}
      </div>
      {list.length === 0 && (
        <div style={{ textAlign: 'center', padding: '40px 10px', color: C.mute, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <Pia mood="night" size={100} />
          {filter === 'open' ? 'No open orders. New WhatsApp orders appear here.' : 'Nothing here yet.'}
        </div>
      )}
      {list.map((o) => <OrderCard key={o.code} o={o} state={state} act={act} backend={backend} />)}
    </>
  );
}

function OrderCard({ o, state, act, backend }: { o: Order } & SectionProps) {
  const tpl = TEMPLATES[state.settings.template] || TEMPLATES.laundry;
  const [askAmount, setAskAmount] = useState(false);
  const [amount, setAmount] = useState('');
  const [msgOpen, setMsgOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const col = STATUS_COL[o.status] || C.dim;
  const steps = nextStatuses(tpl, o);
  const pipe = tpl.pipelines[o.fulfilment];
  const idx = pipe.indexOf(o.status);

  const billStep = tpl.billAt && o.amount === null ? tpl.billAt : null;
  const go = (status: string) => {
    if (status === billStep && !askAmount) { setAskAmount(true); return; }
    const n = status === billStep && amount.trim() ? Math.round(Number(amount)) : null;
    if (status === billStep && amount.trim() && !(n && n > 0)) return;
    setAskAmount(false);
    act(() => backend.setStatus(o.code, status, n), `#${o.code}: ${tpl.statusLabels[status]}. Customer told on WhatsApp.`);
  };

  return (
    <article style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 20, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 17 }}>#{o.code}</strong>
        <span style={{ fontSize: 12, fontWeight: 700, color: col, background: `${col}1f`, border: `1px solid ${col}55`, borderRadius: 999, padding: '3px 10px' }}>{tpl.statusLabels[o.status]}</span>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 12.5, color: C.dim }}>{when(o.createdAt)}</span>
      </div>

      <div style={{ display: 'grid', gap: 6, fontSize: 14 }}>
        {o.items ? (
          <span style={{ display: 'grid', gap: 3 }}>
            {o.items.map((i) => <span key={i.code}>• {i.name} × {i.qty}{i.unit ? ` ${i.unit}` : ''} <span style={{ color: C.dim }}>· {rupees(i.price * i.qty)}</span></span>)}
            <strong style={{ color: C.mint }}>Total {rupees(o.unitPrice)}</strong>
          </span>
        ) : (
          <span><strong>{o.serviceName}</strong> <span style={{ color: C.dim }}>· {priceText(o.unitPrice, o.unit)}</span>{o.amount !== null && <strong style={{ color: C.mint }}> · Bill {rupees(o.amount)}</strong>}</span>
        )}
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          👤 {o.customerName}
          <a href={`tel:+${o.phone}`} style={{ color: C.saffron, textDecoration: 'none' }}>{displayPhone(o.phone)}</a>
        </span>
        {o.fulfilment === 'pickup' ? (
          <>
            <span>🛵 {tpl.fulfilment.pickup.label}: {o.slotLabel || 'not set'}</span>
            <a href={`https://maps.google.com/?q=${encodeURIComponent(o.address || '')}`} target="_blank" rel="noopener noreferrer" style={{ color: C.soft }}>📍 {o.address}</a>
          </>
        ) : <span>🏪 {tpl.fulfilment.store.ownerLine}{o.slotLabel ? ` · 🗓 ${o.slotLabel}` : ''}</span>}
      </div>

      {o.status !== 'cancelled' && (
        <div style={{ display: 'flex', gap: 4 }} aria-label="Progress">
          {pipe.map((st, i) => <span key={st} title={tpl.statusLabels[st]} style={{ flex: 1, height: 5, borderRadius: 99, background: i <= idx ? col : 'rgba(255,255,255,0.1)' }} />)}
        </div>
      )}

      {askAmount && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <Label text={`Final bill (₹), sent with the ${(tpl.statusLabels[billStep || ''] || 'update').toLowerCase()} message`}>
            <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder="e.g. 240" autoFocus style={{ ...input, width: 180 }} />
          </Label>
          <button type="button" onClick={() => go(billStep || '')} style={btn('primary')}>{amount ? (tpl.ownerActions[billStep || ''] || 'Save') : 'Continue without amount'}</button>
          <button type="button" onClick={() => setAskAmount(false)} style={btn('ghost')}>Back</button>
        </div>
      )}

      {!askAmount && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {steps.map((st, i) => (
            <button key={st} type="button" onClick={() => go(st)} style={{ ...btn(i === 0 ? 'primary' : 'soft'), padding: '10px 16px' }}>
              {tpl.ownerActions[st] || tpl.statusLabels[st]}
            </button>
          ))}
          {o.status === 'placed' && <button type="button" onClick={() => act(() => backend.setStatus(o.code, 'cancelled', null), `#${o.code} cancelled. Customer told.`)} style={{ ...btn('ghost'), padding: '10px 16px' }}>Cancel</button>}
          <button type="button" onClick={() => setMsgOpen((v) => !v)} style={{ ...btn('ghost'), padding: '10px 16px' }}><Icon name="wa" size={16} />Message</button>
        </div>
      )}

      {msgOpen && (
        <form onSubmit={(e) => { e.preventDefault(); if (!msg.trim()) return; act(() => backend.message(o.phone, msg.trim()), `Sent to ${o.customerName}.`); setMsg(''); setMsgOpen(false); }} style={{ display: 'flex', gap: 8 }}>
          <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={`WhatsApp message to ${o.customerName.split(' ')[0]}`} style={input} aria-label="Message" />
          <button type="submit" style={btn('primary')} aria-label="Send"><Icon name="send" size={16} /></button>
        </form>
      )}

      <details>
        <summary style={{ cursor: 'pointer', fontSize: 13, color: C.dim }}>History</summary>
        <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13, color: C.mute, display: 'grid', gap: 4 }}>
          {o.history.map((h, i) => <li key={i}>{tpl.statusLabels[h.status] || h.status} · {when(h.at)} · {h.by}</li>)}
        </ul>
      </details>
    </article>
  );
}

function Prices({ state, act, backend }: SectionProps) {
  const [list, setList] = useState<Service[]>(state.services);
  const [draft, setDraft] = useState({ name: '', unit: 'piece', price: '' });
  const set = (i: number, patch: Partial<Service>) => setList(list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const add = () => {
    if (!draft.name.trim() || !Number(draft.price)) return;
    const code = draft.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || `ITEM_${list.length + 1}`;
    setList([...list, { code: list.some((s) => s.code === code) ? `${code}_${list.length}` : code, name: draft.name.trim(), unit: draft.unit.trim() || 'piece', price: Number(draft.price), active: true, synonyms: [draft.name.trim().toLowerCase()] }]);
    setDraft({ name: '', unit: 'piece', price: '' });
  };
  return (
    <>
      <p style={{ margin: 0, color: C.mute, fontSize: 14 }}>Pia shows these base prices on WhatsApp. You can also change a price by sending <strong style={{ color: C.text }}>price iron 12</strong> to Pia.</p>
      {list.map((s, i) => (
        <div key={s.code} style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 16, padding: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', opacity: s.active === false ? 0.55 : 1 }}>
          <span style={{ flex: '1 1 160px', minWidth: 0 }}>
            <input value={s.name} onChange={(e) => set(i, { name: e.target.value })} aria-label="Service name" style={{ ...input, padding: '9px 12px', fontWeight: 700 }} />
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            ₹<input value={String(s.price)} onChange={(e) => set(i, { price: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })} inputMode="decimal" aria-label={`Price of ${s.name}`} style={{ ...input, width: 84, padding: '9px 10px' }} />
            <span style={{ color: C.dim, fontSize: 13 }}>per</span>
            <input value={s.unit} onChange={(e) => set(i, { unit: e.target.value })} aria-label="Unit" style={{ ...input, width: 80, padding: '9px 10px' }} />
          </span>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: C.soft, cursor: 'pointer' }}>
            <input type="checkbox" checked={s.active !== false} onChange={(e) => set(i, { active: e.target.checked })} /> Offered
          </label>
        </div>
      ))}
      <div style={{ border: `1.5px dashed ${C.line}`, borderRadius: 16, padding: 14, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="New service, e.g. Saree polish" style={{ ...input, flex: '1 1 180px', width: 'auto' }} />
        <input value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value.replace(/[^\d.]/g, '') })} placeholder="Price ₹" inputMode="decimal" style={{ ...input, width: 100 }} />
        <input value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} placeholder="Unit" style={{ ...input, width: 90 }} />
        <button type="button" onClick={add} style={btn('soft')}><Icon name="plus" size={16} />Add</button>
      </div>
      <button type="button" onClick={() => act(() => backend.saveServices(list), 'Prices saved. Pia uses them from the next message.')} style={{ ...btn('primary'), alignSelf: 'flex-start' }}><Icon name="check" />Save prices</button>
    </>
  );
}

function Customers({ state }: SectionProps) {
  if (!state.customers.length) return <p style={{ color: C.mute }}>Customers appear here after their first WhatsApp message.</p>;
  return (
    <>
      {state.customers.map((c) => (
        <div key={c.phone} style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 16, padding: 14, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 40, height: 40, flex: 'none', borderRadius: '50%', background: '#0E9F6E', color: '#0B1028', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{(c.name || '?')[0].toUpperCase()}</span>
          <span style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}>
            <strong style={{ display: 'block', fontSize: 14.5 }}>{c.name || 'Name not given yet'}</strong>
            <span style={{ fontSize: 13, color: C.dim }}>{displayPhone(c.phone)} · {c.orders} {c.orders === 1 ? 'order' : 'orders'}{c.lastSeen ? ` · last message ${when(c.lastSeen)}` : ''}</span>
            {c.address && <span style={{ display: 'block', fontSize: 12.5, color: C.dim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>📍 {c.address}</span>}
          </span>
          <a href={`tel:+${c.phone}`} aria-label={`Call ${c.name || c.phone}`} style={{ ...btn('soft'), padding: '8px 11px' }}><Icon name="phone" size={16} /></a>
        </div>
      ))}
    </>
  );
}

function Shop({ state, act, backend }: SectionProps) {
  const tpl = TEMPLATES[state.settings.template] || TEMPLATES.laundry;
  const [s, setS] = useState<ShopSettings>(state.settings);
  const [slot, setSlot] = useState({ from: '09:00', to: '11:00' });
  const set = (patch: Partial<ShopSettings>) => setS({ ...s, ...patch });
  const phones = (v: string) => v.split(/[,\n]/).map((x) => x.replace(/\D/g, '')).filter((x) => x.length >= 10).map((x) => (x.length === 10 ? `91${x}` : x));
  return (
    <>
      <Label text="Shop name"><input value={s.name} onChange={(e) => set({ name: e.target.value })} style={input} /></Label>
      <Label text="Address (sent to customers)"><textarea value={s.address} onChange={(e) => set({ address: e.target.value })} rows={2} style={{ ...input, resize: 'vertical' }} /></Label>
      <Label text="Google Maps link"><input value={s.mapsUrl || ''} onChange={(e) => set({ mapsUrl: e.target.value })} placeholder="https://maps.google.com/…" style={input} /></Label>
      <Label text="Opening hours"><input value={s.hours} onChange={(e) => set({ hours: e.target.value })} placeholder="8 am to 9 pm, Monday to Saturday" style={input} /></Label>
      <Label text="UPI ID (sent with the bill)"><input value={s.upiId || ''} onChange={(e) => set({ upiId: e.target.value })} placeholder="yourshop@upi" style={input} /></Label>
      <Label text="Google review link (sent after delivery)"><input value={s.reviewUrl || ''} onChange={(e) => set({ reviewUrl: e.target.value })} placeholder="https://g.page/r/…/review" style={input} /></Label>
      <Label text="Owner WhatsApp numbers (get every new order)"><input value={s.ownerPhones.map((p) => p.slice(-10)).join(', ')} onChange={(e) => set({ ownerPhones: phones(e.target.value) })} placeholder="9876543210" style={input} /></Label>
      <Label text={`${tpl.staffLabel} WhatsApp numbers`}><input value={s.riderPhones.map((p) => p.slice(-10)).join(', ')} onChange={(e) => set({ riderPhones: phones(e.target.value) })} placeholder="9876543211" style={input} /></Label>

      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, cursor: 'pointer' }}><input type="checkbox" checked={s.storeEnabled} onChange={(e) => set({ storeEnabled: e.target.checked })} /> {tpl.fulfilment.store.button}</label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, cursor: 'pointer' }}><input type="checkbox" checked={s.pickupEnabled} disabled={!tpl.fulfilment.pickup.enabled} onChange={(e) => set({ pickupEnabled: e.target.checked })} /> {tpl.fulfilment.pickup.button}</label>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: C.soft }}>Time slots customers can pick</span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {s.pickupSlots.map((p) => (
            <span key={p} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.06)', border: `1px solid ${C.line}`, borderRadius: 999, padding: '6px 8px 6px 12px', fontSize: 13.5 }}>
              {p.replace('-', ' to ')}
              <button type="button" onClick={() => set({ pickupSlots: s.pickupSlots.filter((x) => x !== p) })} aria-label={`Remove ${p}`} style={{ background: 'none', border: 'none', color: C.dim, cursor: 'pointer' }}>✕</button>
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="time" value={slot.from} onChange={(e) => setSlot({ ...slot, from: e.target.value })} aria-label="Slot starts" style={{ ...input, width: 130, colorScheme: 'dark' }} />
          to
          <input type="time" value={slot.to} onChange={(e) => setSlot({ ...slot, to: e.target.value })} aria-label="Slot ends" style={{ ...input, width: 130, colorScheme: 'dark' }} />
          <button type="button" onClick={() => { const v = `${slot.from}-${slot.to}`; if (slot.from < slot.to && !s.pickupSlots.includes(v)) set({ pickupSlots: [...s.pickupSlots, v].sort() }); }} style={btn('soft')}><Icon name="plus" size={16} />Add slot</button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: C.soft }}>Closed on (no slots offered)</span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {DAYS.map((d, i) => {
            const on = s.closedDays.includes(i);
            return <button key={d} type="button" aria-pressed={on} onClick={() => set({ closedDays: on ? s.closedDays.filter((x) => x !== i) : [...s.closedDays, i] })} style={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 700, borderRadius: 999, padding: '7px 12px', cursor: 'pointer', border: `1.5px solid ${on ? C.red : C.line}`, background: on ? 'rgba(248,113,113,0.15)' : 'transparent', color: on ? C.red : C.soft }}>{d}</button>;
          })}
        </div>
      </div>

      <button type="button" onClick={() => act(() => backend.saveSettings(s), 'Shop details saved.')} style={{ ...btn('primary'), alignSelf: 'flex-start' }}><Icon name="check" />Save shop details</button>
    </>
  );
}
