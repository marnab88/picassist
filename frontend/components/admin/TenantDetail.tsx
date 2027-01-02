'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, type Channel, type Day, type LogEntry, type Status, type Tenant, type TenantStats } from './api';
import { BIZ, BizIcon, DAYS, DayChart, Kpi, LogList, Modal, PLAN_INFO, Skeleton, StatusBadge, ago, daysLeft, num, rupees, useToast, when } from './ui';
import { useMe } from './AdminShell';

type Service = { code: string; name: string; unit: string; price: number; active?: boolean };
type Order = { code: string; phone: string; customerName: string; serviceName: string; fulfilment: string; slotLabel: string | null; status: string; amount: number | null; createdAt: string; items?: { name: string; qty: number }[] };
type Customer = { phone: string; name: string | null; address: string | null; state: string; createdAt: string; lastInboundAt: string | null; lastOrderCode: string | null };
type Detail = {
  tenant: Tenant; channel: Channel; platform: { defaultChannel: Channel };
  laundrymate: { url: string; updates: boolean };
  settings: { name: string; address: string; hours: string; upiId?: string; reviewUrl?: string; ownerPhones: string[]; riderPhones: string[]; pickupSlots: string[]; closedDays: number[] };
  services: Service[]; orders: Order[]; customers: Customer[]; stats: TenantStats; days: Day[]; log: LogEntry[];
  template: { key: string; name: string; emoji: string; orderWord: string }; status: Status;
};

const TABS = ['Overview', 'Business', 'WhatsApp', 'LaundryMate', 'Shop & services', 'Orders', 'Customers', 'Messages', 'Danger zone'] as const;
type Tab = (typeof TABS)[number];

const dateInput = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 10) : '');
const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const statusColor: Record<string, string> = { placed: '#F5A524', confirmed: '#3B6BF5', cancelled: '#E5484D', delivered: '#0E9F6E', collected: '#0E9F6E', completed: '#0E9F6E' };

function OrderStatus({ s }: { s: string }) {
  const c = statusColor[s] || '#8B5CF6';
  return <span className="ad-badge cap" style={{ background: `${c}1a`, color: c }}>{s.replace(/_/g, ' ')}</span>;
}

export default function TenantDetail() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const [d, setD] = useState<Detail | null>(null);
  const [tab, setTab] = useState<Tab>('Overview');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const [biz, setBiz] = useState<Record<string, string>>({});
  const [wa, setWa] = useState({ channel: 'default', whatsappNumber: '', wishperSession: '', metaPhoneNumberId: '' });
  const [shop, setShop] = useState({ name: '', address: '', hours: '', upiId: '', reviewUrl: '', owners: '', riders: '', slots: '', closed: [] as number[] });
  const [svc, setSvc] = useState<Service[]>([]);
  const [testTo, setTestTo] = useState('');
  const [lmKey, setLmKey] = useState('');
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null);
  const [typed, setTyped] = useState('');

  function fill(x: Detail) {
    const t = x.tenant;
    setD(x);
    setBiz({ businessName: t.businessName, template: t.template, ownerName: t.ownerName, ownerPhone: t.ownerPhone, ownerEmail: t.ownerEmail, city: t.city, gstin: t.gstin,
      plan: t.plan, status: t.status, trialEndsAt: dateInput(t.trialEndsAt), paidUntil: dateInput(t.paidUntil), notes: t.notes });
    setWa({ channel: t.channel, whatsappNumber: t.whatsappNumber, wishperSession: t.wishperSession, metaPhoneNumberId: t.metaPhoneNumberId });
    const s = x.settings;
    setShop({ name: s.name, address: s.address, hours: s.hours, upiId: s.upiId || '', reviewUrl: s.reviewUrl || '', owners: s.ownerPhones.join(', '),
      riders: s.riderPhones.join(', '), slots: s.pickupSlots.join(', '), closed: s.closedDays });
    setSvc(x.services);
    if (!testTo) setTestTo(t.ownerPhone || s.ownerPhones[0] || '');
  }

  const load = () => api<Detail>(`/tenants/${id}`).then(fill).catch((e: Error) => setErr(e.message));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [id]);

  async function patch(body: Record<string, unknown>, okText: string) {
    setBusy(true);
    try { fill(await api<Detail>(`/tenants/${id}`, { method: 'PATCH', body })); toast.ok(okText); }
    catch (e) { toast.err((e as Error).message); }
    finally { setBusy(false); }
  }
  async function action(body: Record<string, unknown>, okText: string) {
    setBusy(true);
    try { fill(await api<Detail>(`/tenants/${id}`, { method: 'POST', body })); toast.ok(okText); return true; }
    catch (e) { toast.err((e as Error).message); return false; }
    finally { setBusy(false); }
  }

  /**
   * Pairing can half-succeed: the bot can read the shop but LaundryMate could
   * not be told where to send updates. That is worth saying out loud rather
   * than showing a green tick over a connection that will go quiet.
   */
  async function connect() {
    setBusy(true);
    try {
      const res = await api<Detail & { connect: { updates: boolean; shop: string; warning: string | null } }>(
        `/tenants/${id}`, { method: 'POST', body: { action: 'connect', key: lmKey } },
      );
      fill(res);
      setLmKey('');
      if (res.connect.warning) toast.err(`Connected to ${res.connect.shop || 'the shop'}, but order updates are off: ${res.connect.warning}`);
      else toast.ok(`Connected to ${res.connect.shop || 'the shop'}. Prices, services and orders now come from their LaundryMate.`);
    } catch (e) { toast.err((e as Error).message); }
    finally { setBusy(false); }
  }

  if (err) return <div className="ad-msg err">{err} <Link href="/superadmin/tenants"><u>Back to tenants</u></Link></div>;
  if (!d) return <div className="ad-grid"><Skeleton h={70} /><Skeleton h={380} /></div>;

  const t = d.tenant;
  const left = t.status === 'trial' ? daysLeft(t.trialEndsAt) : null;
  const word = d.template.orderWord === 'booking' ? 'Bookings' : 'Orders';

  return (
    <>
      <div className="ad-crumb"><Link href="/superadmin/tenants">Tenants</Link> › {t.businessName}</div>
      <div className="ad-head">
        <div className="ad-biz" style={{ gap: 14 }}>
          <BizIcon t={t.template} size={52} />
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>{t.businessName} <StatusBadge s={t.status} /></h1>
            <p>{BIZ[t.template]?.label} · {PLAN_INFO[t.plan].name} plan · <span className={`ad-badge ${d.channel}`}>{d.channel === 'meta' ? 'Meta Cloud API' : 'Wishper'}</span>
              {left !== null && <> · {left <= 0 ? <b style={{ color: '#B42328' }}>trial ended</b> : `${left} trial days left`}</>}</p>
          </div>
        </div>
        <div className="ad-head-r">
          {t.status === 'suspended'
            ? <button className="ad-btn green" disabled={busy} onClick={() => void patch({ status: 'active' }, 'Tenant activated')}>Activate</button>
            : <button className="ad-btn ghost" disabled={busy} onClick={() => void patch({ status: 'suspended' }, 'Tenant suspended. The bot stops replying.')}>Suspend</button>}
          {t.status === 'trial' && <button className="ad-btn amber" disabled={busy} onClick={() => void patch({ status: 'active', trialEndsAt: null }, 'Marked as paid')}>Mark as paid</button>}
        </div>
      </div>

      <div className="ad-tabs" role="tablist">
        {TABS.map((x) => <button key={x} role="tab" aria-selected={tab === x} className={tab === x ? 'on' : ''} onClick={() => setTab(x)}>{x === 'Orders' ? word : x}</button>)}
      </div>

      {tab === 'Overview' && (
        <>
          <div className="ad-kpis">
            <Kpi icon="🧾" color="#F5A524" label={`${word}, 30 days`} value={num(d.stats.orders30)} foot={<><b>{d.stats.ordersToday}</b> today · {num(d.stats.orders)} all time</>} />
            <Kpi icon="⏳" color="#3B6BF5" label="Open now" value={num(d.stats.open)} foot="Waiting for the shop" />
            <Kpi icon="👥" color="#8B5CF6" label="Customers" value={num(d.stats.customers)} foot={`Last active ${ago(t.lastActivityAt)}`} />
            <Kpi icon="₹" color="#0E9F6E" label="Shop revenue, 30 days" value={rupees(d.stats.revenue30)} foot="From billed orders" />
          </div>
          <div className="ad-2col">
            <section className="ad-card"><h2>Activity, last 14 days</h2><p className="sub">Messages and new {word.toLowerCase()} for this shop.</p><DayChart days={d.days} /></section>
            <section className="ad-card">
              <h2>Tenant information</h2>
              <div className="ad-info" style={{ marginTop: 12 }}>
                <div><span>Owner</span><b>{t.ownerName || '–'}</b></div>
                <div><span>Owner WhatsApp</span><b>{t.ownerPhone || '–'}</b></div>
                <div><span>Email</span><b>{t.ownerEmail || '–'}</b></div>
                <div><span>City</span><b>{t.city || '–'}</b></div>
                <div><span>Bot number</span><b>{t.whatsappNumber || '–'}</b></div>
                <div><span>GSTIN</span><b>{t.gstin || '–'}</b></div>
                <div><span>Plan</span><b>{PLAN_INFO[t.plan].name} · {rupees(PLAN_INFO[t.plan].price)}/mo</b></div>
                <div><span>{t.status === 'trial' ? 'Trial ends' : 'Paid until'}</span><b>{when(t.status === 'trial' ? t.trialEndsAt : t.paidUntil)}</b></div>
                <div><span>Joined</span><b>{when(t.createdAt)}</b></div>
                <div><span>Tenant ID</span><b><code>{t.id}</code></b></div>
              </div>
              {t.notes && <p className="ad-small" style={{ marginTop: 14, whiteSpace: 'pre-wrap' }}>📝 {t.notes}</p>}
            </section>
          </div>
          <section className="ad-card">
            <h2>Latest {word.toLowerCase()}</h2>
            <OrdersTable orders={d.orders.slice(0, 6)} word={word} />
          </section>
        </>
      )}

      {tab === 'Business' && (
        <section className="ad-card">
          <h2>Business and billing</h2><p className="sub">Who the tenant is and what they pay for.</p>
          <form onSubmit={(e) => { e.preventDefault(); void patch({ ...biz, trialEndsAt: biz.trialEndsAt || null, paidUntil: biz.paidUntil || null }, 'Business details saved'); }}>
            <div className="ad-form">
              <label>Business name<input value={biz.businessName} onChange={(e) => setBiz({ ...biz, businessName: e.target.value })} required /></label>
              <label>Business type <em>changing it resets services to that type</em>
                <select value={biz.template} onChange={(e) => setBiz({ ...biz, template: e.target.value })}>
                  {Object.entries(BIZ).map(([k, b]) => <option key={k} value={k}>{b.emoji} {b.label}</option>)}
                </select>
              </label>
              <label>Owner name<input value={biz.ownerName} onChange={(e) => setBiz({ ...biz, ownerName: e.target.value })} /></label>
              <label>Owner phone<input value={biz.ownerPhone} onChange={(e) => setBiz({ ...biz, ownerPhone: e.target.value })} inputMode="tel" /></label>
              <label>Owner email<input type="email" value={biz.ownerEmail} onChange={(e) => setBiz({ ...biz, ownerEmail: e.target.value })} /></label>
              <label>City<input value={biz.city} onChange={(e) => setBiz({ ...biz, city: e.target.value })} /></label>
              <label>GSTIN<input value={biz.gstin} onChange={(e) => setBiz({ ...biz, gstin: e.target.value.toUpperCase() })} /></label>
              <label>Plan
                <select value={biz.plan} onChange={(e) => setBiz({ ...biz, plan: e.target.value })}>
                  {Object.entries(PLAN_INFO).map(([k, p]) => <option key={k} value={k}>{p.name} · {rupees(p.price)}/mo</option>)}
                </select>
              </label>
              <label>Status
                <select value={biz.status} onChange={(e) => setBiz({ ...biz, status: e.target.value })}>
                  <option value="trial">Trial</option><option value="active">Active</option><option value="suspended">Suspended (bot stops replying)</option>
                </select>
              </label>
              <label>Trial ends<input type="date" value={biz.trialEndsAt} onChange={(e) => setBiz({ ...biz, trialEndsAt: e.target.value })} /></label>
              <label>Paid until<input type="date" value={biz.paidUntil} onChange={(e) => setBiz({ ...biz, paidUntil: e.target.value })} /></label>
              <label className="wide">Internal notes <em>only admins see these</em><textarea value={biz.notes} onChange={(e) => setBiz({ ...biz, notes: e.target.value })} /></label>
            </div>
            <div className="ad-actions"><button className="ad-btn amber" disabled={busy}>Save business details</button></div>
          </form>
        </section>
      )}

      {tab === 'WhatsApp' && (
        <div className="ad-grid">
          <section className="ad-card">
            <h2>Channel</h2>
            <p className="sub">How this shop sends and receives WhatsApp messages. The platform default is <b>{d.platform.defaultChannel === 'meta' ? 'Meta Cloud API' : 'Wishper'}</b> (change it in Settings).</p>
            <div className="ad-ch">
              {([['default', 'Platform default', `Follows Settings (now ${d.platform.defaultChannel === 'meta' ? 'Meta' : 'Wishper'})`], ['wishper', 'Wishper', 'QR-linked number · numbered text menus'], ['meta', 'Meta Cloud API', 'Official · buttons and lists']] as const).map(([k, title, desc]) => (
                <button type="button" key={k} className={`ad-chbtn ${wa.channel === k ? 'on' : ''}`} onClick={() => setWa({ ...wa, channel: k })}><b>{title}</b><small>{desc}</small></button>
              ))}
            </div>
            <div className="ad-form" style={{ marginTop: 16 }}>
              <label>Shop's bot number<input value={wa.whatsappNumber} onChange={(e) => setWa({ ...wa, whatsappNumber: e.target.value })} inputMode="tel" placeholder="917790074265" /></label>
              <label>Wishper session code <em>routes Wishper messages to this shop</em><input value={wa.wishperSession} onChange={(e) => setWa({ ...wa, wishperSession: e.target.value.trim() })} placeholder={d.status.wishper.defaultSession || '9febc6cd-1df7-…'} /></label>
              <label>Meta phone number ID <em>routes Meta messages to this shop</em><input value={wa.metaPhoneNumberId} onChange={(e) => setWa({ ...wa, metaPhoneNumberId: e.target.value.trim() })} placeholder={d.status.meta.defaultPhoneId || 'from Meta API Setup'} /></label>
            </div>
            <div className="ad-actions"><button className="ad-btn amber" disabled={busy} onClick={() => void patch(wa, 'WhatsApp settings saved')}>Save WhatsApp settings</button></div>
          </section>
          <div className="ad-2even">
            <section className="ad-card">
              <h2>Send a test message</h2><p className="sub">Goes out through this shop's active channel ({d.channel === 'meta' ? 'Meta' : 'Wishper'}).</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="98612 14269" inputMode="tel" aria-label="Phone number" />
                <button className="ad-btn" disabled={busy || !testTo} onClick={() => void action({ action: 'test', to: testTo }, 'Test sent. Check the Messages tab.')}>Send</button>
              </div>
            </section>
            <section className="ad-card">
              <h2>Webhook URLs</h2><p className="sub">The same for every tenant; messages are routed by session code or phone number ID.</p>
              <div className="ad-kv">
                <div><span>Wishper</span><code>{d.status.webhooks.wishper}</code></div>
                <div><span>Meta</span><code>{d.status.webhooks.meta}</code></div>
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === 'LaundryMate' && (
        <div className="ad-grid">
          <section className="ad-card">
            <h2>LaundryMate connection</h2>
            <p className="sub">
              When a shop runs LaundryMate, the bot reads that shop's own services, prices, customers and
              orders instead of the copies kept here, and an order it books appears on their counter screen.
              The shop's staff move orders along in LaundryMate; the bot never does.
            </p>

            {d.laundrymate.url ? (
              <>
                <div className="ad-kv">
                  <div><span>Reading from</span><code>{d.laundrymate.url}</code></div>
                  <div>
                    <span>Order updates</span>
                    {d.laundrymate.updates
                      ? <b style={{ color: '#0E9F6E' }}>on — customers are told when their order moves</b>
                      : <b style={{ color: '#B42328' }}>off — paste a fresh key to turn them on</b>}
                  </div>
                </div>
                <div className="ad-actions">
                  <button className="ad-btn ghost" disabled={busy} onClick={() => void action({ action: 'disconnect' }, 'Disconnected. The bot is back on its own data.')}>Disconnect</button>
                </div>
              </>
            ) : (
              <p className="ad-msg">Not connected. This shop's bot is running on PicAssist's own services and prices.</p>
            )}

            <div className="ad-form" style={{ marginTop: 16 }}>
              <label>
                Connection key <em>from Settings › WhatsApp chatbot in the shop's LaundryMate</em>
                <input value={lmKey} onChange={(e) => setLmKey(e.target.value.trim())} placeholder="lmk_…" spellCheck={false} />
              </label>
            </div>
            <div className="ad-actions">
              <button className="ad-btn amber" disabled={busy || !lmKey} onClick={() => void connect()}>
                {d.laundrymate.url ? 'Replace connection' : 'Connect'}
              </button>
            </div>
            <p className="sub" style={{ marginTop: 10 }}>
              One key is all that is needed — it carries the shop's address and token, and we tell their
              LaundryMate where to send order updates ourselves.
            </p>
          </section>

          <section className="ad-card">
            <h2>What stays here</h2>
            <p className="sub">
              A connected shop still keeps its conversations on PicAssist: where each customer is in the
              menu, what they have half-said, and the message history in the Messages tab. Only the facts —
              services, prices, customers, orders — come from LaundryMate. If their LaundryMate cannot be
              reached, the bot stays quiet rather than quoting a price that may have changed.
            </p>
          </section>
        </div>
      )}

      {tab === 'Shop & services' && (
        <div className="ad-grid">
          <section className="ad-card">
            <h2>Shop details</h2><p className="sub">What the bot tells customers. Owners and staff manage orders by replying on WhatsApp.</p>
            <div className="ad-form">
              <label>Shop name (shown to customers)<input value={shop.name} onChange={(e) => setShop({ ...shop, name: e.target.value })} /></label>
              <label>Opening hours<input value={shop.hours} onChange={(e) => setShop({ ...shop, hours: e.target.value })} placeholder="8 am to 9 pm, Monday to Saturday" /></label>
              <label className="wide">Address<input value={shop.address} onChange={(e) => setShop({ ...shop, address: e.target.value })} /></label>
              <label>UPI ID<input value={shop.upiId} onChange={(e) => setShop({ ...shop, upiId: e.target.value })} /></label>
              <label>Google review link<input value={shop.reviewUrl} onChange={(e) => setShop({ ...shop, reviewUrl: e.target.value })} /></label>
              <label>Owner WhatsApp numbers <em>not the bot's own number</em><input value={shop.owners} onChange={(e) => setShop({ ...shop, owners: e.target.value })} placeholder="9861214269, 9437…" /></label>
              <label>Staff / rider numbers<input value={shop.riders} onChange={(e) => setShop({ ...shop, riders: e.target.value })} /></label>
              <label className="wide">Time slots <em>24-hour, comma separated</em><input value={shop.slots} onChange={(e) => setShop({ ...shop, slots: e.target.value })} placeholder="09:00-11:00, 17:00-19:00" /></label>
              <div className="wide"><div style={{ fontSize: 13, fontWeight: 600, color: '#3A4062', marginBottom: 6 }}>Closed on</div>
                <div className="ad-days">{DAYS.map((x, i) => (
                  <button type="button" key={x} className={shop.closed.includes(i) ? 'on' : ''} onClick={() => setShop({ ...shop, closed: shop.closed.includes(i) ? shop.closed.filter((n) => n !== i) : [...shop.closed, i] })}>{x}</button>
                ))}</div>
              </div>
            </div>
            <div className="ad-actions">
              <button className="ad-btn amber" disabled={busy} onClick={() => void patch({ shop: {
                name: shop.name, address: shop.address, hours: shop.hours, upiId: shop.upiId, reviewUrl: shop.reviewUrl,
                mapsUrl: shop.address ? `https://maps.google.com/?q=${encodeURIComponent(shop.address)}` : '',
                ownerPhones: list(shop.owners), riderPhones: list(shop.riders), pickupSlots: list(shop.slots), closedDays: shop.closed,
              } }, 'Shop details saved')}>Save shop details</button>
            </div>
          </section>
          <section className="ad-card">
            <h2>Services and prices</h2><p className="sub">{d.template.emoji} {d.template.name} template. Untick a service to hide it from customers.</p>
            <div className="ad-table-wrap">
              <table className="ad-table">
                <thead><tr><th>On</th><th>Service</th><th>Unit</th><th style={{ width: 160 }}>Price (₹)</th></tr></thead>
                <tbody>{svc.map((s, i) => (
                  <tr key={s.code}>
                    <td><input type="checkbox" style={{ width: 18, height: 18 }} checked={s.active !== false} onChange={(e) => setSvc(svc.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))} aria-label={`Offer ${s.name}`} /></td>
                    <td><input value={s.name} onChange={(e) => setSvc(svc.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /><small><code>{s.code}</code></small></td>
                    <td>{s.unit}</td>
                    <td><input type="number" min={0} value={s.price} onChange={(e) => setSvc(svc.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)))} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="ad-actions" style={{ marginTop: 34 }}><button className="ad-btn amber" disabled={busy} onClick={() => void action({ action: 'services', services: svc }, 'Prices saved')}>Save services</button></div>
          </section>
        </div>
      )}

      {tab === 'Orders' && <section className="ad-card"><h2>{word}</h2><p className="sub">The latest 100, newest first.</p><OrdersTable orders={d.orders} word={word} /></section>}

      {tab === 'Customers' && (
        <section className="ad-card">
          <h2>Customers</h2><p className="sub">{num(d.stats.customers)} people have messaged this shop.</p>
          {d.customers.length === 0 ? <div className="ad-empty"><b>No customers yet</b>They appear after their first message.</div> : (
            <div className="ad-table-wrap"><table className="ad-table">
              <thead><tr><th>Name</th><th>Phone</th><th>Address</th><th>Last order</th><th>Last message</th><th>Since</th></tr></thead>
              <tbody>{d.customers.map((c) => (
                <tr key={c.phone}><td><b>{c.name || '–'}</b></td><td>{c.phone}</td><td style={{ maxWidth: 260 }}>{c.address || '–'}</td><td>{c.lastOrderCode ? `#${c.lastOrderCode}` : '–'}</td><td>{ago(c.lastInboundAt)}</td><td>{when(c.createdAt)}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </section>
      )}

      {tab === 'Messages' && (
        <section className="ad-card">
          <h2>Message log <button className="ad-btn ghost sm" style={{ marginLeft: 'auto' }} onClick={() => void load()}>↻ Refresh</button></h2>
          <p className="sub">The latest 100 messages in and out, with any sending errors.</p>
          <LogList log={d.log} />
        </section>
      )}

      {tab === 'Danger zone' && (
        <section className="ad-card" style={{ borderColor: '#F6C9CB' }}>
          <h2>Danger zone</h2><p className="sub">These cannot be undone.</p>
          <div className="ad-list">
            <div className="r"><span className="grow"><b>Clear customers and {word.toLowerCase()}</b><small>Keeps the tenant, its settings and prices. Numbering starts again.</small></span>
              <button className="ad-btn danger" onClick={() => { setTyped(''); setConfirm('reset'); }}>Clear data</button></div>
            <div className="r"><span className="grow"><b>Delete tenant</b><small>{me?.role === 'owner' ? 'Removes the tenant and all its data. Its WhatsApp messages will go unanswered.' : 'Only the owner can delete tenants.'}</small></span>
              <button className="ad-btn danger" disabled={me?.role !== 'owner'} onClick={() => { setTyped(''); setConfirm('delete'); }}>Delete tenant</button></div>
          </div>
        </section>
      )}

      {confirm && (
        <Modal title={confirm === 'delete' ? `Delete ${t.businessName}?` : `Clear ${t.businessName}'s data?`}
          sub={`Type the tenant ID ${t.id} to confirm. This cannot be undone.`} onClose={() => setConfirm(null)}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t.id} autoFocus aria-label="Tenant ID" />
          <div className="ad-actions">
            <button className="ad-btn ghost" onClick={() => setConfirm(null)}>Cancel</button>
            <button className="ad-btn danger" disabled={typed !== t.id || busy} onClick={async () => {
              if (confirm === 'reset') { if (await action({ action: 'reset' }, 'Customers and orders cleared')) setConfirm(null); return; }
              setBusy(true);
              try { await api(`/tenants/${t.id}`, { method: 'DELETE' }); location.href = '/superadmin/tenants'; }
              catch (e) { toast.err((e as Error).message); setBusy(false); }
            }}>{confirm === 'delete' ? 'Delete for good' : 'Clear data'}</button>
          </div>
        </Modal>
      )}
      {toast.node}
    </>
  );
}

function OrdersTable({ orders, word }: { orders: Order[]; word: string }) {
  if (!orders.length) return <div className="ad-empty"><b>No {word.toLowerCase()} yet</b>Send “Hi” to the shop's WhatsApp number to try it.</div>;
  return (
    <div className="ad-table-wrap"><table className="ad-table">
      <thead><tr><th>#</th><th>Customer</th><th>What</th><th>How</th><th>Slot</th><th>Status</th><th>Amount</th><th>Placed</th></tr></thead>
      <tbody>{orders.map((o) => (
        <tr key={o.code}>
          <td><b>#{o.code}</b></td>
          <td>{o.customerName}<small>{o.phone}</small></td>
          <td style={{ maxWidth: 240 }}>{o.items?.length ? o.items.map((i) => `${i.qty}× ${i.name}`).join(', ') : o.serviceName}</td>
          <td>{o.fulfilment === 'pickup' ? 'Pickup / delivery' : 'At shop'}</td>
          <td>{o.slotLabel || '–'}</td>
          <td><OrderStatus s={o.status} /></td>
          <td>{o.amount != null ? rupees(o.amount) : '–'}</td>
          <td>{when(o.createdAt, true)}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
