'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { bapi, fmtT, phoneFmt, stageOf, SOURCE_LABEL, type Appt } from './bapi';
import { useBiz } from './BizShell';
import { Kpi, Skeleton, ago } from '../admin/ui';

type O = {
  today: string; offset: number;
  kpis: { newLeads7: number; booked7: number; needsReply: number; showRate: number | null; attended30: number; noShow30: number };
  todays: Pick<Appt, 'id' | 'start' | 'end' | 'name' | 'phone' | 'serviceName' | 'staffName' | 'state'>[];
  needsReply: { phone: string; name: string | null; preview: string; at: string; unread: number; reason: string }[];
  funnel: { new: number; qualified: number; booked: number; attended: number };
  alerts: { overdue: number; failed: number; unmarked: number; upcomingJobs: number; handoffs: number };
  recentLeads: { id: string; name: string | null; phone: string; stage: string; source: string; interest: string; createdAt: string }[];
};
const STATE: Record<string, [string, string]> = { confirmed: ['Confirmed', '#3B6BF5'], checked_in: ['Checked in', '#8B5CF6'], attended: ['Attended', '#0E9F6E'], no_show: ['No-show', '#E5484D'], cancelled: ['Cancelled', '#94A3B8'] };

export default function Overview() {
  const { user, tenant } = useBiz();
  const [o, setO] = useState<O | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    const load = () => bapi<O>('/overview').then(setO).catch((e: Error) => setErr(e.message));
    void load(); const h = setInterval(load, 30000); return () => clearInterval(h);
  }, []);
  const hour = new Date().getHours();
  const staff = user.role === 'staff';
  const max = o ? Math.max(1, o.funnel.new) : 1;

  return (
    <>
      <div className="ux-head">
        <div><h1>{hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, {user.name.replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, '').split(' ')[0]}</h1>
          <p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · {tenant.businessName}</p></div>
        {!staff && <div className="ux-head-r">
          <Link className="ux-btn ghost" href="/app/inbox">💬 Inbox</Link>
          {tenant.appointment && <Link className="ux-btn amber" href="/app/calendar?new=1">＋ New booking</Link>}
        </div>}
      </div>
      {err && <div className="ux-msg err">{err}</div>}
      {!o ? <div className="ux-grid"><div className="ux-kpis">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={120} />)}</div><Skeleton h={300} /></div> : (
        <>
          {!staff && <div className="ux-kpis">
            <Kpi icon="✨" color="#3B6BF5" label="New leads, 7 days" value={o.kpis.newLeads7} foot="People who messaged or were added" />
            <Kpi icon="📅" color="#0E9F6E" label={tenant.appointment ? 'Bookings, 7 days' : 'Orders, 7 days'} value={o.kpis.booked7} foot="Confirmed" />
            <Kpi icon="💬" color="#F59E0B" label="Needs a reply" value={o.kpis.needsReply} foot={o.kpis.needsReply ? <Link href="/app/inbox?f=reply" style={{ color: '#B45309', fontWeight: 700 }}>Open inbox →</Link> : 'All caught up 🎉'} />
            <Kpi icon="✅" color="#8B5CF6" label="Show-up rate, 30 days" value={o.kpis.showRate === null ? '–' : `${o.kpis.showRate}%`} foot={`${o.kpis.attended30} attended · ${o.kpis.noShow30} no-show`} />
          </div>}

          <div className="ux-2col">
            <section className="ux-card">
              <h2>Today’s schedule <span className="ux-badge plain">{o.todays.length}</span>{tenant.appointment && <Link href="/app/calendar" className="ux-btn ghost sm" style={{ marginLeft: 'auto' }}>Calendar</Link>}</h2>
              <p className="sub">{staff ? 'Your appointments today.' : 'All appointments today (IST).'}</p>
              {o.todays.length === 0 ? <div className="ux-empty"><b>Nothing booked today</b>{tenant.appointment ? 'New bookings from WhatsApp appear here.' : 'Orders are handled on WhatsApp.'}</div> : (
                <div className="ux-list">{o.todays.map((a) => (
                  <Link key={a.id} href={`/app/calendar?a=${a.id}`}>
                    <b style={{ minWidth: 70 }}>{fmtT(Date.parse(a.start), o.offset * 60000)}</b>
                    <span className="grow"><b>{a.name}</b><small>{a.serviceName} · {a.staffName} · {a.id}</small></span>
                    <span className="bz-chip" style={{ background: `${STATE[a.state][1]}1a`, color: STATE[a.state][1] }}>{STATE[a.state][0]}</span>
                  </Link>
                ))}</div>
              )}
            </section>
            <section className="ux-card">
              <h2>Needs attention</h2>
              <p className="sub">Things the bot can’t finish on its own.</p>
              <div className="ux-health">
                {!staff && <div><span>Chats waiting for a person</span><b style={{ color: o.alerts.handoffs ? '#B45309' : undefined }}>{o.alerts.handoffs}</b></div>}
                {!staff && <div><span>Overdue follow-ups</span><b style={{ color: o.alerts.overdue ? '#B42328' : undefined }}>{o.alerts.overdue}</b></div>}
                <div><span>Past appointments not marked</span><b style={{ color: o.alerts.unmarked ? '#B45309' : undefined }}>{o.alerts.unmarked}</b></div>
                {!staff && <div><span>Failed reminders, 7 days</span><b style={{ color: o.alerts.failed ? '#B42328' : undefined }}>{o.alerts.failed}</b></div>}
                {!staff && <div><span>Reminders scheduled</span><b>{o.alerts.upcomingJobs}</b></div>}
              </div>
            </section>
          </div>

          {!staff && <div className="ux-2col">
            <section className="ux-card">
              <h2>Waiting for your reply</h2>
              <p className="sub">The bot handed these over, or a person took the chat.</p>
              {o.needsReply.length === 0 ? <p className="ux-small">No one is waiting. 👍</p> : (
                <div className="ux-list">{o.needsReply.map((c) => (
                  <Link key={c.phone} href={`/app/inbox?c=${c.phone}`}>
                    <span className="grow"><b>{c.name || phoneFmt(c.phone)}</b><small>{c.preview}</small></span>
                    <small style={{ color: '#6B7194' }}>{ago(c.at)}</small>{c.unread ? <span className="bz-unread">{c.unread}</span> : null}
                  </Link>
                ))}</div>
              )}
            </section>
            <section className="ux-card">
              <h2>Lead funnel <span className="ux-badge plain">30 days</span></h2>
              <p className="sub">How enquiries turn into {tenant.appointment ? 'visits' : 'orders'}.</p>
              <div className="bz-funnel">
                {([['Enquiries', o.funnel.new], ['Qualified', o.funnel.qualified], [tenant.appointment ? 'Booked' : 'Ordered', o.funnel.booked], [tenant.appointment ? 'Attended' : 'Completed', o.funnel.attended]] as const).map(([k, v]) => (
                  <div key={k}><span>{k}</span><i style={{ width: `${(v / max) * 100}%` }} /><b>{v}</b></div>
                ))}
              </div>
              <h2 style={{ marginTop: 20 }}>Newest leads</h2>
              <div className="ux-list">{o.recentLeads.map((l) => (
                <Link key={l.id} href={`/app/leads?l=${l.id}`}>
                  <span className="grow"><b>{l.name || phoneFmt(l.phone)}</b><small>{SOURCE_LABEL[l.source] || l.source}{l.interest ? ` · ${l.interest}` : ''} · {ago(l.createdAt)}</small></span>
                  <span className="bz-chip" style={{ background: `${stageOf(l.stage).color}1a`, color: stageOf(l.stage).color }}>{stageOf(l.stage).label}</span>
                </Link>
              ))}{o.recentLeads.length === 0 && <p className="ux-small">No leads yet. They appear when customers message your WhatsApp number.</p>}</div>
            </section>
          </div>}
        </>
      )}
    </>
  );
}
