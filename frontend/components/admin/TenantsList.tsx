'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, type Tenant, type TenantStats, type TenantStatus } from './api';
import { BIZ, BizIcon, Modal, PLAN_INFO, Skeleton, StatusBadge, ago, daysLeft, num, rupees, useToast, when } from './ui';

type Row = Tenant & { stats: TenantStats };

const EMPTY = { businessName: '', template: 'laundry', ownerName: '', ownerPhone: '', ownerEmail: '', city: '', plan: 'starter', status: 'trial', whatsappNumber: '', channel: 'default', wishperSession: '' };

export default function TenantsList() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | TenantStatus>('all');
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ ...EMPTY });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toast = useToast();

  const load = () => api<{ tenants: Row[] }>('/tenants').then((r) => setRows(r.tenants)).catch((e: Error) => toast.err(e.message));
  useEffect(() => {
    void load();
    try { if (new URLSearchParams(location.search).get('new')) setAdding(true); } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows || []).filter((r) => (filter === 'all' || r.status === filter)
      && (!s || [r.businessName, r.ownerName, r.ownerPhone, r.city, r.whatsappNumber, r.id].some((x) => (x || '').toLowerCase().includes(s))));
  }, [rows, q, filter]);

  const counts = useMemo(() => {
    const c = { all: rows?.length || 0, active: 0, trial: 0, suspended: 0 };
    rows?.forEach((r) => { c[r.status] += 1; });
    return c;
  }, [rows]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r = await api<{ tenant: Tenant }>('/tenants', { method: 'POST', body: { ...f, shop: { name: f.businessName, ownerPhones: f.ownerPhone ? [f.ownerPhone] : [] } } });
      location.href = `/superadmin/tenants/${r.tenant.id}`;
    } catch (e2) { setErr((e2 as Error).message); setBusy(false); }
  }

  return (
    <>
      <div className="ad-head">
        <div><h1>Tenants</h1><p>Every business using PicAssist, with its plan, WhatsApp channel and activity.</p></div>
        <div className="ad-head-r"><button className="ad-btn amber" onClick={() => { setF({ ...EMPTY }); setAdding(true); }}>＋ Add tenant</button></div>
      </div>

      <div className="ad-toolbar">
        <input placeholder="Search name, owner, phone, city…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search tenants" />
        <div className="ad-seg" role="tablist">
          {(['all', 'active', 'trial', 'suspended'] as const).map((k) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{k === 'all' ? 'All' : k[0].toUpperCase() + k.slice(1)} · {counts[k]}</button>
          ))}
        </div>
      </div>

      <section className="ad-card" style={{ paddingBottom: 20 }}>
        {!rows ? <Skeleton h={260} /> : shown.length === 0 ? (
          <div className="ad-empty"><b>{rows.length ? 'No tenants match' : 'No tenants yet'}</b>{rows.length ? 'Try another search or filter.' : 'Add your first business to put its WhatsApp number to work.'}</div>
        ) : (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead><tr><th>Business</th><th>Owner</th><th>WhatsApp</th><th>Plan</th><th>Status</th><th>Orders 30d</th><th>Revenue 30d</th><th>Last active</th></tr></thead>
              <tbody>
                {shown.map((r) => {
                  const left = r.status === 'trial' ? daysLeft(r.trialEndsAt) : null;
                  return (
                    <tr key={r.id} className="click" onClick={() => { location.href = `/superadmin/tenants/${r.id}`; }}>
                      <td><div className="ad-biz"><BizIcon t={r.template} /><span><b>{r.businessName}</b><small>{BIZ[r.template]?.label}{r.city ? ` · ${r.city}` : ''}</small></span></div></td>
                      <td>{r.ownerName || '–'}<small>{r.ownerPhone || r.ownerEmail}</small></td>
                      <td>{r.whatsappNumber || '–'}<small><span className={`ad-badge ${r.channel === 'default' ? 'plain' : r.channel}`} style={{ marginTop: 4 }}>{r.channel === 'default' ? 'Default channel' : r.channel === 'meta' ? 'Meta' : 'Wishper'}</span></small></td>
                      <td>{PLAN_INFO[r.plan].name}<small>{rupees(PLAN_INFO[r.plan].price)}/mo</small></td>
                      <td><StatusBadge s={r.status} />{left !== null && <small style={{ marginTop: 4 }}>{left <= 0 ? 'Trial ended' : `${left}d left`}</small>}</td>
                      <td><b>{num(r.stats.orders30)}</b><small>{r.stats.open} open</small></td>
                      <td>{rupees(r.stats.revenue30)}</td>
                      <td>{ago(r.lastActivityAt)}<small>since {when(r.createdAt)}</small></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {adding && (
        <Modal title="Add a tenant" sub="A new business on PicAssist. You can fill in the shop details on the next screen." onClose={() => setAdding(false)}>
          <form onSubmit={create}>
            {err && <div className="ad-msg err">{err}</div>}
            <div className="ad-form">
              <label className="wide">Business name<input value={f.businessName} onChange={(e) => setF({ ...f, businessName: e.target.value })} required autoFocus placeholder="Sparkle Laundry" /></label>
              <label>Business type
                <select value={f.template} onChange={(e) => setF({ ...f, template: e.target.value })}>
                  {Object.entries(BIZ).map(([k, b]) => <option key={k} value={k}>{b.emoji} {b.label}</option>)}
                </select>
              </label>
              <label>City<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="Cuttack" /></label>
              <label>Owner name<input value={f.ownerName} onChange={(e) => setF({ ...f, ownerName: e.target.value })} /></label>
              <label>Owner WhatsApp <em>gets new orders</em><input value={f.ownerPhone} onChange={(e) => setF({ ...f, ownerPhone: e.target.value })} placeholder="98612 14269" inputMode="tel" /></label>
              <label>Owner email<input type="email" value={f.ownerEmail} onChange={(e) => setF({ ...f, ownerEmail: e.target.value })} /></label>
              <label>Shop's bot number<input value={f.whatsappNumber} onChange={(e) => setF({ ...f, whatsappNumber: e.target.value })} placeholder="91 77900 74265" inputMode="tel" /></label>
              <label>Plan
                <select value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })}>
                  {Object.entries(PLAN_INFO).map(([k, p]) => <option key={k} value={k}>{p.name} · {rupees(p.price)}/mo</option>)}
                </select>
              </label>
              <label>Status
                <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
                  <option value="trial">Trial (14 days)</option><option value="active">Active (paid)</option>
                </select>
              </label>
              <label>Channel
                <select value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })}>
                  <option value="default">Platform default</option><option value="wishper">Wishper</option><option value="meta">Meta Cloud API</option>
                </select>
              </label>
              <label>Wishper session code <em>if using Wishper</em><input value={f.wishperSession} onChange={(e) => setF({ ...f, wishperSession: e.target.value.trim() })} placeholder="9febc6cd-…" /></label>
            </div>
            <div className="ad-actions">
              <button type="button" className="ad-btn ghost" onClick={() => setAdding(false)}>Cancel</button>
              <button className="ad-btn amber" disabled={busy}>{busy ? 'Creating…' : 'Create tenant'}</button>
            </div>
          </form>
        </Modal>
      )}
      {toast.node}
    </>
  );
}
