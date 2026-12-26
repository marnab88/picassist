'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, type Day, type LogEntry, type Status, type TenantStatus, type Channel } from './api';
import { BIZ, BizIcon, DayChart, Kpi, LogList, Skeleton, StatusBadge, ago, daysLeft, num, rupees, when } from './ui';
import { useMe } from './AdminShell';

type Dash = {
  totals: { tenants: number; active: number; trial: number; suspended: number; mrr: number; orders30: number; ordersToday: number; customers: number; revenue30: number };
  days: Day[];
  top: { id: string; businessName: string; template: string; status: TenantStatus; orders30: number; customers: number; revenue30: number; open: number }[];
  recent: { id: string; businessName: string; template: string; status: TenantStatus; plan: string; createdAt: string }[];
  trialsEnding: { id: string; businessName: string; trialEndsAt: string }[];
  log: LogEntry[];
  platform: { defaultChannel: Channel };
  status: Status;
};

export default function Dashboard() {
  const me = useMe();
  const [d, setD] = useState<Dash | null>(null);
  const [err, setErr] = useState('');

  const load = () => api<Dash>('/dashboard').then(setD).catch((e: Error) => setErr(e.message));
  useEffect(() => { void load(); const h = setInterval(load, 30000); return () => clearInterval(h); }, []);

  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const today = d?.days[d.days.length - 1];
  const msgs14 = d ? d.days.reduce((s, x) => s + x.in + x.out, 0) : 0;
  const err14 = d ? d.days.reduce((s, x) => s + x.err, 0) : 0;

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>{hello}, {me?.name || me?.username}</h1>
          <p>Here is how PicAssist is doing today, {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}.</p>
        </div>
        <div className="ad-head-r">
          <button className="ad-btn ghost" onClick={() => void load()}>↻ Refresh</button>
          <Link className="ad-btn amber" href="/superadmin/tenants?new=1">＋ Add tenant</Link>
        </div>
      </div>
      {err && <div className="ad-msg err">{err}</div>}
      {d?.status.storage === 'memory' && <div className="ad-msg warn">Storage is in memory only, so data can vanish when Vercel restarts. Connect Upstash Redis to this Vercel project.</div>}

      {!d ? (
        <div className="ad-grid"><div className="ad-kpis">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={120} />)}</div><Skeleton h={280} /></div>
      ) : (
        <>
          <div className="ad-kpis">
            <Kpi icon="🏪" color="#3B6BF5" label="Tenants" value={num(d.totals.tenants)}
              foot={<><b>{d.totals.active}</b> active · {d.totals.trial} trial · {d.totals.suspended} suspended</>} />
            <Kpi icon="₹" color="#0E9F6E" label="Monthly recurring revenue" value={rupees(d.totals.mrr)} foot="From active paid plans" />
            <Kpi icon="🧾" color="#F5A524" label="Orders today" value={num(d.totals.ordersToday)} foot={<><b>{num(d.totals.orders30)}</b> in the last 30 days</>} />
            <Kpi icon="💬" color="#8B5CF6" label="Messages today" value={num((today?.in || 0) + (today?.out || 0))}
              foot={<>{today?.in || 0} in · {today?.out || 0} out{today?.err ? <span style={{ color: '#B42328' }}> · {today.err} error{today.err === 1 ? '' : 's'}</span> : null}</>} />
          </div>

          <div className="ad-2col">
            <section className="ad-card">
              <h2>Activity, last 14 days</h2>
              <p className="sub">{num(msgs14)} messages and {num(d.days.reduce((s, x) => s + x.orders, 0))} orders across all tenants{err14 ? `, ${err14} error${err14 === 1 ? '' : 's'}` : ''}.</p>
              <DayChart days={d.days} />
            </section>
            <section className="ad-card">
              <h2>Platform health</h2>
              <p className="sub">Default channel for new tenants: <b>{d.platform.defaultChannel === 'meta' ? 'Meta Cloud API' : 'Wishper'}</b></p>
              <div className="ad-health">
                <div><span>Storage</span>{d.status.storage === 'redis' ? <span className="ad-badge active">Redis</span> : <span className="ad-badge suspended">Memory only</span>}</div>
                <div><span>Wishper API key</span>{d.status.wishper.ready ? <span className="ad-badge active">Set</span> : <span className="ad-badge suspended">Missing</span>}</div>
                <div><span>Wishper webhook secret</span>{d.status.wishper.secret ? <span className="ad-badge active">Set</span> : <span className="ad-badge trial">Not set</span>}</div>
                <div><span>Meta access token</span>{d.status.meta.ready ? <span className="ad-badge active">Set</span> : <span className="ad-badge trial">Not yet</span>}</div>
                <div><span>Customers served</span><b>{num(d.totals.customers)}</b></div>
                <div><span>Shop revenue, 30 days</span><b>{rupees(d.totals.revenue30)}</b></div>
              </div>
            </section>
          </div>

          <div className="ad-2col">
            <section className="ad-card">
              <h2>Top tenants <span className="ad-badge plain">last 30 days</span></h2>
              <p className="sub">Ranked by orders.</p>
              {d.top.length === 0 ? <div className="ad-empty"><b>No tenants yet</b>Add your first business to get started.</div> : (
                <div className="ad-table-wrap">
                  <table className="ad-table">
                    <thead><tr><th>Business</th><th>Status</th><th>Orders</th><th>Open</th><th>Customers</th><th>Revenue</th></tr></thead>
                    <tbody>
                      {d.top.map((t) => (
                        <tr key={t.id} className="click" onClick={() => { location.href = `/superadmin/tenants/${t.id}`; }}>
                          <td><div className="ad-biz"><BizIcon t={t.template} /><span><b>{t.businessName}</b><small>{BIZ[t.template]?.label}</small></span></div></td>
                          <td><StatusBadge s={t.status} /></td>
                          <td><b>{num(t.orders30)}</b></td><td>{t.open}</td><td>{num(t.customers)}</td><td>{rupees(t.revenue30)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section className="ad-card">
              <h2>Needs attention</h2>
              <p className="sub">Trials ending in the next 4 days.</p>
              {d.trialsEnding.length === 0 ? <p className="ad-small">Nothing right now. 🎉</p> : (
                <div className="ad-list">
                  {d.trialsEnding.map((t) => {
                    const left = daysLeft(t.trialEndsAt) ?? 0;
                    return (
                      <Link key={t.id} href={`/superadmin/tenants/${t.id}`}>
                        <span className="ad-dot" style={{ background: left <= 0 ? '#E5484D' : '#F5A524' }} />
                        <span className="grow"><b>{t.businessName}</b><small>{left <= 0 ? 'Trial ended' : `${left} day${left === 1 ? '' : 's'} left`} · {when(t.trialEndsAt)}</small></span>›
                      </Link>
                    );
                  })}
                </div>
              )}
              <h2 style={{ marginTop: 20 }}>Newest tenants</h2>
              <div className="ad-list">
                {d.recent.map((t) => (
                  <Link key={t.id} href={`/superadmin/tenants/${t.id}`}>
                    <span className="ad-biz"><BizIcon t={t.template} size={30} /></span>
                    <span className="grow"><b>{t.businessName}</b><small>Joined {ago(t.createdAt)}</small></span>
                    <StatusBadge s={t.status} />
                  </Link>
                ))}
                {d.recent.length === 0 && <p className="ad-small">No tenants yet.</p>}
              </div>
            </section>
          </div>

          <section className="ad-card">
            <h2>Live message feed</h2>
            <p className="sub">The latest messages across every tenant. Updates every 30 seconds.</p>
            <LogList log={d.log} showTenant />
          </section>
        </>
      )}
    </>
  );
}
