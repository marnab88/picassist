'use client';

import { useCallback, useEffect, useState } from 'react';
import Pia from '../Pia';
import Phone from './Phone';
import { demo, type BotData } from '@/lib/bot/demo';
import { displayPhone } from '@/lib/bot/engine';
import type { InMessage } from '@/lib/bot/types';

const C = { bg: '#070B1E', panel: 'rgba(20,27,58,0.72)', line: '#2B3463', text: '#FFFFFF', soft: '#D6D9EE', mute: '#B8BDD9', dim: '#8C92B5', saffron: '#F5A524', mint: '#34D399' };
const RETURNING = '919811100002';

const pill = (on: boolean) => ({
  fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, borderRadius: 999, padding: '8px 14px', cursor: 'pointer',
  border: `1.5px solid ${on ? C.saffron : C.line}`, background: on ? C.saffron : 'transparent', color: on ? '#0B1028' : C.soft,
}) as const;

function ShopAvatar() {
  return <span style={{ fontSize: 20 }}>🧺</span>;
}

export default function Simulator() {
  const [data, setData] = useState<BotData | null>(null);
  const [customer, setCustomer] = useState<string>('');
  const [staff, setStaff] = useState<'owner' | 'rider'>('owner');
  const [typing, setTyping] = useState<Record<string, number>>({});

  const refresh = useCallback(() => setData(demo.load()), []);
  useEffect(() => {
    refresh();
    setCustomer((c) => c || demo.newCustomerPhone());
    return demo.subscribe(refresh);
  }, [refresh]);

  if (!data || !customer) {
    return <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Pia mood="thinking" size={110} /></div>;
  }

  const ownerPhone = data.settings.ownerPhones[0];
  const riderPhone = data.settings.riderPhones[0];
  const staffPhone = staff === 'owner' ? ownerPhone : riderPhone;

  const send = (phone: string) => async (msg: InMessage, title?: string) => {
    setTyping((t) => ({ ...t, [phone]: (t[phone] || 0) + 1 }));
    await demo.send(phone, msg, title);
    setTyping((t) => ({ ...t, [phone]: Math.max(0, (t[phone] || 1) - 1) }));
  };

  const known = data.customers[customer];
  const customerLabel = known?.name || 'New customer';
  const otherCustomers = Object.values(data.customers).filter((c) => ![...data.settings.ownerPhones, ...data.settings.riderPhones].includes(c.phone));
  const unread = (phone: string) => (data.threads[phone] || []).filter((t) => t.dir === 'out').length;

  const reset = () => {
    demo.reset();
    setCustomer(demo.newCustomerPhone());
  };

  return (
    <div className="page-dark" style={{ minHeight: '100vh', background: C.bg, color: C.text, fontFamily: "var(--font-jakarta), 'Plus Jakarta Sans', system-ui, sans-serif", backgroundImage: 'radial-gradient(#141B3A 1px, transparent 1px)', backgroundSize: '26px 26px' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', padding: '18px clamp(16px, 4vw, 40px)', borderBottom: `1px solid ${C.line}`, background: 'rgba(13,19,48,0.85)' }}>
        <a href="/" style={{ color: C.text, textDecoration: 'none', fontWeight: 800, fontSize: 21, letterSpacing: '-0.03em' }}>Pıc<span style={{ color: '#6EE7B7' }}>Assist</span></a>
        <span style={{ fontSize: 13, color: C.dim, borderLeft: `1px solid ${C.line}`, paddingLeft: 16 }}>WhatsApp ordering bot · live demo</span>
        <span style={{ flex: 1 }} />
        <a href="/owner" target="_blank" rel="noopener" style={{ ...pill(false), textDecoration: 'none' }}>Open owner page ↗</a>
        <button type="button" onClick={reset} style={pill(false)}>Reset demo</button>
      </header>

      <main style={{ maxWidth: 1180, margin: '0 auto', padding: '28px clamp(14px, 3vw, 32px) 60px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <section style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 460px', minWidth: 0 }}>
            <span style={{ fontSize: 12.5, fontWeight: 800, letterSpacing: '0.14em', color: C.saffron }}>FOR SHOPS WITH NO WEBSITE</span>
            <h1 style={{ margin: '8px 0 10px', fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1 }}>
              Customers order on WhatsApp.<br /><span style={{ color: C.saffron }}>Pia does the rest.</span>
            </h1>
            <p style={{ margin: 0, color: C.mute, fontSize: 16, lineHeight: 1.6, maxWidth: 620 }}>
              Try it as a customer of <strong style={{ color: C.text }}>{data.settings.name}</strong> on the left: say Hi, pick a service, choose store visit or pickup. Then update the order as the owner or the delivery boy on the right, and watch the customer get each update.
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 12.5, color: C.dim, fontWeight: 700 }}>Business type</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" style={pill(true)}>🧺 Laundry</button>
              {['🛒 Grocery', '🥦 Vegetables', '💇 Salon', '🏋️ Gym'].map((b) => (
                <button key={b} type="button" disabled title="Coming soon" style={{ ...pill(false), opacity: 0.5, cursor: 'not-allowed' }}>{b}</button>
              ))}
            </div>
            <span style={{ fontSize: 12, color: C.dim }}>Grocery, vegetables, salon and gym templates are next.</span>
          </div>
        </section>

        <div className="sim-grid">
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 15 }}>Customer</strong>
              <span style={{ fontSize: 12.5, color: C.dim }}>{displayPhone(customer)}</span>
              <span style={{ flex: 1 }} />
              <select value={customer} onChange={(e) => setCustomer(e.target.value)} aria-label="Chat as customer"
                style={{ background: '#0F1534', color: C.text, border: `1px solid ${C.line}`, borderRadius: 10, padding: '7px 10px', fontFamily: 'inherit', fontSize: 13 }}>
                {!known && <option value={customer}>New customer</option>}
                {otherCustomers.map((c) => <option key={c.phone} value={c.phone}>{c.name || displayPhone(c.phone)}{c.phone === RETURNING ? ' (returning)' : ''}</option>)}
              </select>
              <button type="button" onClick={() => setCustomer(demo.newCustomerPhone())} style={{ ...pill(false), padding: '6px 12px', fontSize: 12.5 }}>+ New customer</button>
            </div>
            <Phone
              title={data.settings.name}
              subtitle="Business account"
              avatar={<ShopAvatar />}
              thread={data.threads[customer] || []}
              typing={(typing[customer] || 0) > 0}
              onSend={send(customer)}
              placeholder={`Message as ${customerLabel}`}
              quickReplies={['Hi', 'status', 'kitna rate hai?', 'dry clean karna hai', 'timing?']}
              allowLocation
            />
          </section>

          <section style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 15 }}>Shop staff</strong>
              <span style={{ flex: 1 }} />
              <button type="button" onClick={() => setStaff('owner')} style={{ ...pill(staff === 'owner'), padding: '6px 12px', fontSize: 12.5 }}>Owner ({unread(ownerPhone)})</button>
              {riderPhone && <button type="button" onClick={() => setStaff('rider')} style={{ ...pill(staff === 'rider'), padding: '6px 12px', fontSize: 12.5 }}>Delivery boy ({unread(riderPhone)})</button>}
            </div>
            <Phone
              title="Pia for your shop"
              subtitle={staff === 'owner' ? `Owner · ${displayPhone(ownerPhone)}` : `Delivery · ${displayPhone(riderPhone)}`}
              avatar={<Pia mood="wave" size={34} />}
              thread={data.threads[staffPhone] || []}
              typing={(typing[staffPhone] || 0) > 0}
              onSend={send(staffPhone)}
              placeholder={staff === 'owner' ? 'Try: orders, L1002 ready 240, price iron 12' : 'Try: orders, L1002 picked'}
              quickReplies={staff === 'owner' ? ['help', 'orders', 'prices'] : ['help', 'orders']}
            />
          </section>
        </div>

        <section className="sim-how" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
          {[
            ['1', 'Customer says Hi', 'Pia knows a returning customer by their number and asks a new one for their name.'],
            ['2', 'Books in a few taps', 'Service list with base prices, then store visit or door pickup with address and time slot.'],
            ['3', 'Owner updates on WhatsApp', 'One tap on Picked up, Mark ready or Delivered. Or use the owner page.'],
            ['4', 'Customer is told at every step', 'Including the final bill, UPI ID and a review link after delivery.'],
          ].map(([n, t, d]) => (
            <div key={n} style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 18, padding: 16, display: 'flex', gap: 12 }}>
              <span style={{ width: 30, height: 30, flex: 'none', borderRadius: '50%', background: 'rgba(245,165,36,0.15)', color: C.saffron, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>
              <span><strong style={{ display: 'block', fontSize: 14.5 }}>{t}</strong><span style={{ fontSize: 13.5, color: C.mute, lineHeight: 1.5 }}>{d}</span></span>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
