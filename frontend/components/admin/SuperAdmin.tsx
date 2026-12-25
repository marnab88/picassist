'use client';

import { useEffect, useState } from 'react';

type Channel = 'wishper' | 'meta';
type Snapshot = {
  config: { channel: Channel; template: string; shop: Record<string, unknown>; updatedAt: string };
  settings: { name: string; address: string; hours: string; upiId?: string; reviewUrl?: string; ownerPhones: string[]; riderPhones: string[]; pickupSlots: string[]; closedDays: number[] };
  services: { code: string; name: string; price: number; unit: string }[];
  orders: { code: string; customerName: string; phone: string; serviceName: string; status: string; amount: number | null; createdAt: string }[];
  customers: number;
  log: { at: string; dir: 'in' | 'out' | 'error'; channel: Channel; phone: string; text: string }[];
  templates: { key: string; name: string; emoji: string }[];
  status: {
    storage: 'redis' | 'memory';
    wishper: { ready: boolean; base: string; session: string; secret: boolean };
    meta: { ready: boolean; verifyToken: boolean; appSecret: boolean };
    webhooks: { wishper: string; meta: string };
  };
};

const KEY_STORE = 'picassist_admin_key';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function SuperAdmin() {
  const [key, setKey] = useState('');
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', address: '', hours: '', upiId: '', reviewUrl: '', owners: '', riders: '', slots: '', closed: [] as number[], template: 'laundry' });
  const [testTo, setTestTo] = useState('');
  const [note, setNote] = useState('');

  async function call(method: 'GET' | 'POST', body?: unknown, k = key) {
    setBusy(true); setErr('');
    try {
      const res = await fetch('/api/admin/live', {
        method, cache: 'no-store',
        headers: { 'x-admin-key': k, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || `Error ${res.status}`);
      setSnap(j as Snapshot);
      fill(j as Snapshot);
      try { sessionStorage.setItem(KEY_STORE, k); } catch { /* private mode */ }
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally { setBusy(false); }
  }

  function fill(s: Snapshot) {
    setForm({
      name: s.settings.name, address: s.settings.address, hours: s.settings.hours, upiId: s.settings.upiId || '', reviewUrl: s.settings.reviewUrl || '',
      owners: s.settings.ownerPhones.join(', '), riders: s.settings.riderPhones.join(', '), slots: s.settings.pickupSlots.join(', '),
      closed: s.settings.closedDays, template: s.config.template,
    });
  }

  useEffect(() => {
    let k = '';
    try { k = sessionStorage.getItem(KEY_STORE) || ''; } catch { /* ignore */ }
    if (k) { setKey(k); void call('GET', undefined, k); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

  async function setChannel(c: Channel) {
    if (!snap || c === snap.config.channel) return;
    if (!confirm(`Switch all WhatsApp traffic to ${c === 'meta' ? 'Meta Cloud API' : 'Wishper'}?`)) return;
    if (await call('POST', { action: 'save', config: { channel: c } })) setNote(`Channel switched to ${c === 'meta' ? 'Meta Cloud API' : 'Wishper'}.`);
  }

  async function saveShop() {
    if (snap && form.template !== snap.config.template && !confirm('Changing the business type resets the services and prices to that template. Continue?')) return;
    const ok = await call('POST', { action: 'save', config: { template: form.template, shop: {
      name: form.name, address: form.address, hours: form.hours, upiId: form.upiId, reviewUrl: form.reviewUrl,
      mapsUrl: form.address ? `https://maps.google.com/?q=${encodeURIComponent(form.address)}` : '',
      ownerPhones: list(form.owners), riderPhones: list(form.riders), pickupSlots: list(form.slots), closedDays: form.closed,
    } } });
    if (ok) setNote('Shop settings saved.');
  }

  async function test() {
    if (await call('POST', { action: 'test', to: testTo, text: '✅ PicAssist test: this WhatsApp channel works.' })) setNote('Test sent. Check the log below.');
  }

  async function reset() {
    if (!confirm('Delete all live customers and orders and start fresh? This cannot be undone.')) return;
    if (await call('POST', { action: 'reset' })) setNote('Live data cleared.');
  }

  if (!snap) {
    return (
      <main className="sa">
        <style>{CSS}</style>
        <form className="sa-login" onSubmit={(e) => { e.preventDefault(); void call('GET'); }}>
          <h1>PicAssist super admin</h1>
          <p>Enter the admin key (the <code>SUPERADMIN_KEY</code> set on Vercel).</p>
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Admin key" autoFocus />
          <button disabled={busy || !key}>{busy ? 'Checking…' : 'Open'}</button>
          {err && <div className="sa-err">{err}</div>}
        </form>
      </main>
    );
  }

  const st = snap.status;
  const active = snap.config.channel;

  return (
    <main className="sa">
      <style>{CSS}</style>
      <header className="sa-top">
        <h1>Super admin <span>live WhatsApp pilot</span></h1>
        <div className="sa-top-r">
          <button className="ghost" onClick={() => void call('GET')} disabled={busy}>{busy ? '…' : 'Refresh'}</button>
          <button className="ghost" onClick={() => { try { sessionStorage.removeItem(KEY_STORE); } catch { /* ignore */ } setSnap(null); setKey(''); }}>Lock</button>
        </div>
      </header>
      {err && <div className="sa-err">{err}</div>}
      {note && <div className="sa-note" onClick={() => setNote('')}>{note}</div>}
      {st.storage === 'memory' && (
        <div className="sa-warn">Storage is in memory only, so orders can vanish when Vercel restarts. Add the Upstash Redis integration to this Vercel project.</div>
      )}

      <section className="sa-card">
        <h2>WhatsApp channel</h2>
        <p className="sa-sub">Every reply goes out through the active channel. Switch to Meta when your Cloud API number is approved.</p>
        <div className="sa-ch">
          {(['wishper', 'meta'] as Channel[]).map((c) => {
            const ready = c === 'wishper' ? st.wishper.ready : st.meta.ready;
            return (
              <button key={c} className={`sa-chbtn ${active === c ? 'on' : ''}`} onClick={() => void setChannel(c)} disabled={busy}>
                <b>{c === 'wishper' ? 'Wishper' : 'Meta Cloud API'}</b>
                <small>{c === 'wishper' ? 'QR-linked number · text replies · pilot' : 'Official API · buttons and lists'}</small>
                <i className={ready ? 'ok' : 'no'}>{active === c ? 'Active' : ready ? 'Keys set' : 'Keys missing'}</i>
              </button>
            );
          })}
        </div>
        <div className="sa-grid2">
          <div className="sa-kv">
            <h3>Wishper</h3>
            <div><span>API</span><code>{st.wishper.base}</code></div>
            <div><span>API key</span>{st.wishper.ready ? '✅ set' : '❌ WISHPER_API_KEY missing'}</div>
            <div><span>Session</span><code>{st.wishper.session}</code></div>
            <div><span>Webhook secret</span>{st.wishper.secret ? '✅ set' : '⚠️ not set'}</div>
            <div><span>Webhook URL</span><code className="sel">{st.webhooks.wishper}</code></div>
          </div>
          <div className="sa-kv">
            <h3>Meta Cloud API</h3>
            <div><span>Token + number</span>{st.meta.ready ? '✅ set' : '❌ META_ACCESS_TOKEN / META_PHONE_NUMBER_ID'}</div>
            <div><span>Verify token</span>{st.meta.verifyToken ? '✅ set' : '⚠️ META_VERIFY_TOKEN'}</div>
            <div><span>App secret</span>{st.meta.appSecret ? '✅ set' : '⚠️ META_APP_SECRET'}</div>
            <div><span>Webhook URL</span><code className="sel">{st.webhooks.meta}</code></div>
          </div>
        </div>
        <div className="sa-row">
          <input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="Send a test to (e.g. 98612 14269)" />
          <button onClick={() => void test()} disabled={busy || !testTo}>Send test</button>
        </div>
      </section>

      <section className="sa-card">
        <h2>Shop on this number</h2>
        <div className="sa-form">
          <label>Business type
            <select value={form.template} onChange={(e) => setForm({ ...form, template: e.target.value })}>
              {snap.templates.map((t) => <option key={t.key} value={t.key}>{t.emoji} {t.name}</option>)}
            </select>
          </label>
          <label>Shop name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="wide">Address<input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
          <label>Opening hours<input value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} /></label>
          <label>UPI ID<input value={form.upiId} onChange={(e) => setForm({ ...form, upiId: e.target.value })} /></label>
          <label>Owner WhatsApp numbers<input value={form.owners} onChange={(e) => setForm({ ...form, owners: e.target.value })} placeholder="9861214269, …" /></label>
          <label>Staff / rider numbers<input value={form.riders} onChange={(e) => setForm({ ...form, riders: e.target.value })} /></label>
          <label>Time slots<input value={form.slots} onChange={(e) => setForm({ ...form, slots: e.target.value })} placeholder="09:00-11:00, 17:00-19:00" /></label>
          <label>Google review link<input value={form.reviewUrl} onChange={(e) => setForm({ ...form, reviewUrl: e.target.value })} /></label>
          <div className="wide sa-days"><span>Closed on</span>
            {DAYS.map((d, i) => (
              <button type="button" key={d} className={form.closed.includes(i) ? 'on' : ''}
                onClick={() => setForm({ ...form, closed: form.closed.includes(i) ? form.closed.filter((x) => x !== i) : [...form.closed, i] })}>{d}</button>
            ))}
          </div>
        </div>
        <p className="sa-sub">The owner number must be different from the bot&apos;s own number. Owners manage orders by replying on WhatsApp (e.g. <code>B1002 done 240</code>).</p>
        <div className="sa-row"><button onClick={() => void saveShop()} disabled={busy}>Save shop</button></div>
      </section>

      <section className="sa-card">
        <h2>Orders <span className="sa-pill">{snap.orders.length} recent · {snap.customers} customers</span></h2>
        {snap.orders.length === 0 ? <p className="sa-sub">No orders yet. Send &quot;Hi&quot; to the shop&apos;s WhatsApp number to try it.</p> : (
          <table className="sa-t"><thead><tr><th>Order</th><th>Customer</th><th>What</th><th>Status</th><th>Amount</th><th>Placed</th></tr></thead>
            <tbody>{snap.orders.map((o) => (
              <tr key={o.code}><td><b>#{o.code}</b></td><td>{o.customerName}<small>{o.phone}</small></td><td>{o.serviceName}</td>
                <td><span className="sa-st">{o.status.replace(/_/g, ' ')}</span></td><td>{o.amount != null ? `₹${o.amount}` : '–'}</td>
                <td>{new Date(o.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td></tr>
            ))}</tbody></table>
        )}
      </section>

      <section className="sa-card">
        <h2>Message log <span className="sa-pill">latest 60</span></h2>
        <div className="sa-log">
          {snap.log.length === 0 && <p className="sa-sub">Nothing yet.</p>}
          {snap.log.map((l, i) => (
            <div key={i} className={`sa-l ${l.dir}`}>
              <span className="t">{new Date(l.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
              <span className="d">{l.dir === 'in' ? '⬇ in' : l.dir === 'out' ? '⬆ out' : '⚠ error'}</span>
              <span className="p">{l.phone}</span>
              <span className="x">{l.text}</span>
            </div>
          ))}
        </div>
        <div className="sa-row"><button className="danger" onClick={() => void reset()} disabled={busy}>Clear live customers and orders</button></div>
      </section>
    </main>
  );
}

const CSS = `
.sa{min-height:100vh;background:#0B1028;color:#E8ECF8;font-family:Inter,system-ui,sans-serif;padding:28px clamp(14px,4vw,48px) 60px}
.sa code{font-family:ui-monospace,Menlo,monospace;font-size:12px;background:#1A2148;padding:2px 6px;border-radius:6px;color:#9FE5C8;word-break:break-all}
.sa button{background:#F5A524;color:#0B1028;border:0;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer}
.sa button:disabled{opacity:.55;cursor:default}.sa button.ghost{background:#1A2148;color:#E8ECF8}.sa button.danger{background:#3A1520;color:#FF8A9B}
.sa input,.sa select{width:100%;background:#121938;border:1px solid #273063;color:#E8ECF8;border-radius:10px;padding:10px 12px;font:inherit;margin-top:6px}
.sa-login{max-width:380px;margin:12vh auto;background:#121938;border:1px solid #273063;border-radius:18px;padding:28px;display:grid;gap:12px}
.sa-login h1{margin:0;font-size:22px}.sa-login p{margin:0;color:#9AA3C7;font-size:14px}
.sa-top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px}
.sa-top h1{margin:0;font-size:24px}.sa-top h1 span{font-size:13px;color:#7FE0B5;background:#0E9F6E22;padding:4px 10px;border-radius:99px;margin-left:8px;vertical-align:middle}
.sa-top-r{display:flex;gap:8px}
.sa-card{background:#121938;border:1px solid #273063;border-radius:18px;padding:22px;margin-bottom:18px}
.sa-card h2{margin:0 0 6px;font-size:18px;display:flex;gap:10px;align-items:center}
.sa-card h3{margin:0 0 8px;font-size:14px;color:#F5A524}
.sa-sub{color:#9AA3C7;font-size:13.5px;margin:4px 0 14px}
.sa-err{background:#3A1520;color:#FF9AAA;padding:10px 14px;border-radius:10px;margin-bottom:14px;font-size:14px}
.sa-note{background:#0E9F6E26;color:#8BF0C6;padding:10px 14px;border-radius:10px;margin-bottom:14px;font-size:14px;cursor:pointer}
.sa-warn{background:#F5A52422;color:#FFD38A;padding:10px 14px;border-radius:10px;margin-bottom:14px;font-size:14px}
.sa-ch{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px}
.sa .sa-chbtn{background:#0F1532;color:#E8ECF8;border:2px solid #273063;text-align:left;display:grid;gap:4px;padding:16px;border-radius:14px}
.sa .sa-chbtn.on{border-color:#0E9F6E;background:#0E9F6E18}
.sa-chbtn b{font-size:16px}.sa-chbtn small{color:#9AA3C7;font-weight:500}
.sa-chbtn i{font-style:normal;font-size:12px;justify-self:start;padding:3px 9px;border-radius:99px;margin-top:4px}
.sa-chbtn i.ok{background:#0E9F6E33;color:#8BF0C6}.sa-chbtn i.no{background:#F5A52428;color:#FFD38A}
.sa-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.sa-kv{background:#0F1532;border-radius:12px;padding:14px;display:grid;gap:7px;font-size:13.5px}
.sa-kv div{display:grid;grid-template-columns:120px 1fr;gap:8px;align-items:start}.sa-kv span{color:#9AA3C7}
.sa-kv .sel{user-select:all}
.sa-row{display:flex;gap:10px;margin-top:14px;align-items:center}.sa-row input{margin:0;max-width:340px}
.sa-form{display:grid;grid-template-columns:1fr 1fr;gap:12px}.sa-form label{font-size:13px;color:#9AA3C7}.sa-form .wide{grid-column:1/-1}
.sa-days{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13px;color:#9AA3C7}.sa-days span{margin-right:6px}
.sa .sa-days button{background:#0F1532;color:#C8CEE6;padding:6px 11px;border:1px solid #273063;font-weight:600}
.sa .sa-days button.on{background:#F5A524;color:#0B1028;border-color:#F5A524}
.sa-pill{font-size:12px;font-weight:600;color:#9AA3C7;background:#1A2148;padding:3px 10px;border-radius:99px}
.sa-t{width:100%;border-collapse:collapse;font-size:13.5px}.sa-t th{text-align:left;color:#9AA3C7;font-weight:600;padding:8px;border-bottom:1px solid #273063}
.sa-t td{padding:9px 8px;border-bottom:1px solid #1C2450;vertical-align:top}.sa-t small{display:block;color:#7D86AC}
.sa-st{background:#1A2148;padding:3px 9px;border-radius:99px;font-size:12px;text-transform:capitalize}
.sa-log{max-height:420px;overflow:auto;background:#0A0F26;border-radius:12px;padding:8px;font-size:12.5px}
.sa-l{display:grid;grid-template-columns:72px 62px 112px 1fr;gap:8px;padding:6px 8px;border-bottom:1px solid #151C40}
.sa-l .t{color:#6E78A0}.sa-l .p{color:#9AA3C7}.sa-l .x{white-space:pre-wrap;word-break:break-word}
.sa-l.in .d{color:#7FB7FF}.sa-l.out .d{color:#7FE0B5}.sa-l.error .d,.sa-l.error .x{color:#FF8A9B}
@media(max-width:760px){.sa-ch,.sa-grid2,.sa-form{grid-template-columns:1fr}.sa-l{grid-template-columns:62px 1fr}.sa-l .p{display:none}}
`;
