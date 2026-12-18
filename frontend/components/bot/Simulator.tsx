'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Pia from '../Pia';
import Phone from './Phone';
import { BIZ } from './BizIcons';
import { BUSINESS_TYPES, demo, type BotData, type BusinessType } from '@/lib/bot/demo';
import { displayPhone } from '@/lib/bot/engine';
import { RETURNING_PHONE, TEMPLATES } from '@/lib/bot/store';
import type { InMessage } from '@/lib/bot/types';

const FEATURES: Record<BusinessType, string[]> = {
  laundry: ['Door pickup with time slots', 'Bill and UPI ID sent when ready', 'Delivery boy gets pickup tasks', 'Google review asked after delivery'],
  grocery: ['Customers type their list: "2 kg rice, 1 atta"', 'Cart with quantities and live total', 'Home delivery slots or collect', 'Packed and out-for-delivery updates'],
  vegetables: ['Hindi names understood: tamatar, pyaz, aloo', 'Collect from the stall or home delivery', "Today's rates in one tap", 'Repeat last basket in two taps'],
  salon: ['Appointment slots at the salon', 'Home service with stylist on the way', 'Final bill sent after the service', 'Review request after every visit'],
  gym: ['Free trial bookings in seconds', 'Plans and fees on WhatsApp', 'Trainer confirms every visit', 'Joining fee sent with UPI ID'],
};

const QUICK: Record<BusinessType, string[]> = {
  laundry: ['Hi', 'status', 'kitna rate hai?', 'dry clean karna hai', 'timing?'],
  grocery: ['Hi', '2 kg rice, 1 atta and 3 milk', 'checkout', 'status', 'price list'],
  vegetables: ['Hi', '2 kg tamatar, 1 kg pyaz', 'aur 1 kg aloo', 'done', 'status'],
  salon: ['Hi', 'facial karwana hai', 'haircut', 'status', 'price list'],
  gym: ['Hi', 'free trial chahiye', 'kitna fees hai', 'status', 'timing?'],
};

const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};

export default function Simulator() {
  const [shop, setShop] = useState<BusinessType>('laundry');
  const [data, setData] = useState<BotData | null>(null);
  const [customer, setCustomer] = useState('');
  const [staff, setStaff] = useState<'owner' | 'rider'>('owner');
  const [typing, setTyping] = useState<Record<string, number>>({});
  const [mobileView, setMobileView] = useState<'customer' | 'staff'>('customer');
  const [flash, setFlash] = useState(0);
  const outCount = useRef(0);

  const refresh = useCallback(() => setData(demo.load()), []);
  useEffect(() => {
    const t = demo.init();
    setShop(t);
    setData(demo.load());
    setCustomer(demo.newCustomerPhone());
    return demo.subscribe(refresh);
  }, [refresh]);

  // Light up the beams between the phones whenever Pia sends something.
  const totalOut = useMemo(() => (data ? Object.values(data.threads).reduce((n, t) => n + t.filter((x) => x.dir === 'out').length, 0) : 0), [data]);
  useEffect(() => {
    if (totalOut > outCount.current) setFlash(Date.now());
    outCount.current = totalOut;
  }, [totalOut]);
  const [beamOn, setBeamOn] = useState(false);
  useEffect(() => {
    if (!flash) return;
    setBeamOn(true);
    const t = setTimeout(() => setBeamOn(false), 1400);
    return () => clearTimeout(t);
  }, [flash]);

  const pickShop = (t: BusinessType) => {
    if (t === shop) return;
    demo.setShop(t);
    setShop(t);
    setTyping({});
    setStaff('owner');
    setData(demo.load());
    setCustomer(demo.newCustomerPhone());
    outCount.current = Number.MAX_SAFE_INTEGER;
    try { history.replaceState(null, '', `?shop=${t}`); } catch { /* ignore */ }
  };

  if (!data || !customer) {
    return <div className="sim-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div className="su-float"><Pia mood="thinking" size={110} /></div></div>;
  }

  const tpl = TEMPLATES[shop];
  const biz = BIZ[shop];
  const BizIcon = biz.Icon;
  const ownerPhone = data.settings.ownerPhones[0];
  const riderPhone = data.settings.riderPhones[0];
  const hasRider = !!riderPhone && tpl.riderSteps.length > 0;
  const staffPhone = staff === 'rider' && hasRider ? riderPhone : ownerPhone;

  const send = (phone: string) => async (msg: InMessage, title?: string) => {
    setTyping((t) => ({ ...t, [phone]: (t[phone] || 0) + 1 }));
    await demo.send(phone, msg, title);
    setTyping((t) => ({ ...t, [phone]: Math.max(0, (t[phone] || 1) - 1) }));
  };

  const known = data.customers[customer];
  const staffPhones = [...data.settings.ownerPhones, ...data.settings.riderPhones];
  const otherCustomers = Object.values(data.customers).filter((c) => !staffPhones.includes(c.phone));
  const unread = (phone: string) => (data.threads[phone] || []).filter((t) => t.dir === 'out').length;
  const events = Object.values(data.orders)
    .flatMap((o) => o.history.map((h) => ({ key: `${o.code}-${h.status}-${h.at}`, code: o.code, status: h.status, at: h.at, by: h.by, name: o.customerName })))
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 5);
  const openOrders = Object.values(data.orders).filter((o) => !['delivered', 'collected', 'completed', 'cancelled'].includes(o.status)).length;
  const sampleCode = `${tpl.orderPrefix}${data.seq + (openOrders ? 0 : 1)}`;
  const billWord = tpl.billAt ? Object.keys(tpl.statusWords).find((w) => tpl.statusWords[w] === tpl.billAt) : null;

  const reset = () => {
    demo.reset();
    setTyping({});
    setCustomer(demo.newCustomerPhone());
  };

  return (
    <div className="sim-page" style={{ ['--biz' as string]: biz.color }}>
      <div className="sim-aurora" aria-hidden="true"><span /><span /><span /></div>

      <header className="sim-header">
        <a href="/" className="sim-logo">P<span className="sim-i">ı<i /></span>c<span style={{ color: '#6EE7B7' }}>Assist</span></a>
        <span className="sim-live"><span className="sim-live-dot" />Live demo</span>
        <span style={{ flex: 1 }} />
        <a href={`/owner?shop=${shop}`} target="_blank" rel="noopener" className="sim-ghost">Owner page ↗</a>
        <button type="button" onClick={reset} className="sim-ghost">Reset</button>
      </header>

      <main className="sim-main">
        <section className="sim-hero">
          <div style={{ minWidth: 0 }}>
            <span className="sim-eyebrow">For shops with no website</span>
            <h1 className="sim-h1">Your shop runs on <span className="sim-grad">WhatsApp.</span><br />Pia runs the rest.</h1>
            <p className="sim-lead">Customers say <strong>Hi</strong>, order in a few taps and get every update on WhatsApp. No app to install, no website needed. Pick a business and try both sides of the chat.</p>
            <div className="sim-stats">
              <span><strong>0</strong> apps to install</span>
              <span><strong>24×7</strong> replies</span>
              <span><strong>5</strong> business types</span>
              <span><strong>Hindi</strong> and Hinglish</span>
            </div>
          </div>
          <div className="sim-orbit" aria-hidden="true">
            <div className="sim-orbit-ring" />
            <div className="sim-orbit-pia su-float"><Pia mood="wave" size={120} /></div>
            {BUSINESS_TYPES.map((t, i) => {
              const B = BIZ[t];
              return (
                <span key={t} className="sim-orbit-item" style={{ ['--i' as string]: i, ['--n' as string]: BUSINESS_TYPES.length }}>
                  <span className="sim-orbit-badge" style={{ boxShadow: `0 0 0 2px ${B.color}55, 0 10px 30px ${B.color}40` }}><B.Icon size={38} animate /></span>
                </span>
              );
            })}
          </div>
        </section>

        <nav className="sim-picker" aria-label="Business type">
          {BUSINESS_TYPES.map((t) => {
            const B = BIZ[t];
            const on = t === shop;
            return (
              <button key={t} type="button" onClick={() => pickShop(t)} aria-pressed={on} className={`sim-card${on ? ' on' : ''}`} style={{ ['--c' as string]: B.color }}>
                <span className="sim-card-icon"><B.Icon size={52} animate={on} /></span>
                <strong>{B.label}</strong>
                <span>{B.tag}</span>
              </button>
            );
          })}
        </nav>

        <section className="sim-features" key={shop}>
          <span className="sim-features-title"><BizIcon size={30} animate /> <strong>{data.settings.name}</strong> on WhatsApp</span>
          <ul>
            {FEATURES[shop].map((f) => <li key={f}><span>✓</span>{f}</li>)}
          </ul>
        </section>

        <div className="sim-switch" role="tablist" aria-label="Which phone">
          <button type="button" role="tab" aria-selected={mobileView === 'customer'} onClick={() => setMobileView('customer')} className={mobileView === 'customer' ? 'on' : ''}>Customer's phone</button>
          <button type="button" role="tab" aria-selected={mobileView === 'staff'} onClick={() => setMobileView('staff')} className={mobileView === 'staff' ? 'on' : ''}>Shop's phone ({unread(ownerPhone) + (hasRider ? unread(riderPhone) : 0)})</button>
        </div>

        <div className={`sim-stage show-${mobileView}`}>
          <section className="sim-col sim-col-customer">
            <div className="sim-col-head">
              <span className="sim-role" style={{ background: 'rgba(52,211,153,0.15)', color: '#34D399' }}>Customer</span>
              <select value={customer} onChange={(e) => setCustomer(e.target.value)} aria-label="Chat as customer" className="sim-select">
                {!known && <option value={customer}>New customer</option>}
                {otherCustomers.map((c) => <option key={c.phone} value={c.phone}>{c.name || displayPhone(c.phone)}{c.phone === RETURNING_PHONE ? ' (returning)' : ''}</option>)}
              </select>
              <button type="button" onClick={() => setCustomer(demo.newCustomerPhone())} className="sim-mini" title="Start as a new customer">+ New</button>
            </div>
            <Phone
              key={`${shop}-${customer}`}
              title={data.settings.name}
              subtitle="Business account"
              avatar={<BizIcon size={30} animate={false} />}
              thread={data.threads[customer] || []}
              typing={(typing[customer] || 0) > 0}
              onSend={send(customer)}
              placeholder="Message"
              quickReplies={QUICK[shop]}
              allowLocation={tpl.fulfilment.pickup.enabled}
            />
          </section>

          <div className={`sim-beam left${beamOn ? ' on' : ''}`} aria-hidden="true"><i /><i /><i /></div>

          <aside className="sim-hub" aria-label="What Pia is doing">
            <div className="sim-hub-pia">
              <span className="sim-pulse" />
              <Pia mood={beamOn ? 'booked' : 'wave'} size={86} />
            </div>
            <strong style={{ fontSize: 15 }}>Pia is live</strong>
            <span style={{ fontSize: 12, color: '#8C92B5', textAlign: 'center' }}>Answering for {data.settings.name}</span>
            <div className="sim-hub-stats">
              <span><strong>{totalOut}</strong>replies</span>
              <span><strong>{Object.keys(data.orders).length}</strong>orders</span>
              <span><strong>{openOrders}</strong>open</span>
            </div>
            <div className="sim-feed">
              <span className="sim-feed-title">Live activity</span>
              {events.map((e) => (
                <div key={e.key} className="sim-feed-item">
                  <span className="sim-feed-dot" style={{ background: e.status === 'cancelled' ? '#F87171' : e.status === 'placed' ? '#F5A524' : '#34D399' }} />
                  <span style={{ minWidth: 0 }}>
                    <strong>#{e.code}</strong> {tpl.statusLabels[e.status] || e.status}
                    <span className="sim-feed-sub">{e.name} · {e.by} · {ago(e.at)}</span>
                  </span>
                </div>
              ))}
            </div>
          </aside>

          <div className={`sim-beam right${beamOn ? ' on' : ''}`} aria-hidden="true"><i /><i /><i /></div>

          <section className="sim-col sim-col-staff">
            <div className="sim-col-head">
              <span className="sim-role" style={{ background: 'rgba(245,165,36,0.15)', color: '#F5A524' }}>Shop</span>
              <button type="button" onClick={() => setStaff('owner')} className={`sim-tab${staff === 'owner' ? ' on' : ''}`}>Owner <b>{unread(ownerPhone)}</b></button>
              {hasRider && <button type="button" onClick={() => setStaff('rider')} className={`sim-tab${staff === 'rider' ? ' on' : ''}`}>{tpl.staffLabel} <b>{unread(riderPhone)}</b></button>}
            </div>
            <Phone
              key={`${shop}-${staffPhone}`}
              title="Pia for your shop"
              subtitle={staff === 'rider' && hasRider ? `${tpl.staffLabel} · ${displayPhone(riderPhone)}` : `Owner · ${displayPhone(ownerPhone)}`}
              avatar={<Pia mood="wave" size={30} />}
              thread={data.threads[staffPhone] || []}
              typing={(typing[staffPhone] || 0) > 0}
              onSend={send(staffPhone)}
              placeholder={staff === 'owner' ? `Try: ${sampleCode}${billWord ? ` ${billWord} 240` : ''}` : `Try: orders`}
              quickReplies={staff === 'owner' ? ['help', 'orders', 'prices'] : ['help', 'orders']}
            />
          </section>
        </div>

        <section className="sim-how">
          {[
            ['💬', 'Customer says Hi', 'Pia knows a returning customer by their number and asks a new one for their name.'],
            ['🛒', 'Orders in a few taps', tpl.cart ? 'Pick items or type the whole list. Pia builds the cart with the total.' : 'Service list with prices, then a visit or a home slot.'],
            ['📲', 'Shop updates in one tap', 'Owner and staff get every order on WhatsApp with buttons. Or use the owner page.'],
            ['🔔', 'Customer told at every step', 'Including the bill, the UPI ID and a review link at the end.'],
          ].map(([icon, t, d]) => (
            <div key={t} className="sim-how-card">
              <span className="sim-how-icon">{icon}</span>
              <strong>{t}</strong>
              <span>{d}</span>
            </div>
          ))}
        </section>

        <section className="sim-cta">
          <div className="su-float" style={{ flex: 'none' }}><Pia mood="booked" size={110} /></div>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <h2>Put Pia on your shop's WhatsApp number</h2>
            <p>Live in a day. Your customers keep using WhatsApp; you stop missing orders.</p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <a href="/signup" className="sim-btn">Start free trial</a>
            <a href="https://wa.me/917978742766?text=Hi%2C%20I%20saw%20the%20PicAssist%20demo" target="_blank" rel="noopener noreferrer" className="sim-btn ghost">Talk to us on WhatsApp</a>
          </div>
        </section>
      </main>
    </div>
  );
}
