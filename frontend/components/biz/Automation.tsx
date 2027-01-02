'use client';

import { useEffect, useState } from 'react';
import { bapi, phoneFmt } from './bapi';
import { useBiz } from './BizShell';
import { Skeleton, useToast } from '../admin/ui';

type Auto = { reminder24h: boolean; reminder2h: boolean; nudges: boolean; nudgeAfterMin: number[]; noShowRebook: boolean; feedback: boolean; feedbackAfterMin: number; quietStart: string; quietEnd: string; handoffAlert: boolean; metaTemplate: string; metaTemplateLang: string };
type Job = { id: string; kind: string; phone: string; name: string | null; ref: string | null; step: number; dueAt: string; status: string; result: string; attempts: number };
type S = { automation: Auto; pending: Job[]; recent: Job[]; optedOut: number; noConsent: number };
const KIND: Record<string, string> = { reminder_24h: '⏰ Reminder, 24 h before', reminder_2h: '⏰ Reminder, 2 h before', nudge: '👋 Follow-up nudge', noshow_rebook: '🔁 No-show rebooking', feedback: '⭐ Thank-you / review' };
const STATUS: Record<string, [string, string]> = { sent: ['Sent', '#0B7A55'], skipped: ['Skipped', '#64748B'], failed: ['Failed', '#B42328'], pending: ['Scheduled', '#2A4FC7'] };
const dur = (m: number) => (m % 1440 === 0 ? `${m / 1440} day${m === 1440 ? '' : 's'}` : m % 60 === 0 ? `${m / 60} h` : `${m} min`);

function Toggle({ on, onChange, title, sub }: { on: boolean; onChange: (v: boolean) => void; title: string; sub: string }) {
  return <div className="bz-toggle"><div><b>{title}</b><small>{sub}</small></div><button type="button" className={`bz-switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} role="switch" aria-checked={on} aria-label={title} /></div>;
}

export default function Automation() {
  const { user, tenant } = useBiz();
  const [s, setS] = useState<S | null>(null);
  const [a, setA] = useState<Auto | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const admin = user.role === 'admin';
  useEffect(() => { bapi<S>('/automation').then((r) => { setS(r); setA(r.automation); }).catch((e: Error) => toast.err(e.message)); }, [toast.err]);
  const dirty = s && a && JSON.stringify(s.automation) !== JSON.stringify(a);

  async function save() {
    if (!a) return;
    setBusy(true);
    try { const r = await bapi<S>('/automation', { method: 'PUT', body: a }); setS(r); setA(r.automation); toast.ok('Automation saved'); }
    catch (e) { toast.err((e as Error).message); }
    finally { setBusy(false); }
  }

  if (!s || !a) return <Skeleton h={420} />;
  const set = (p: Partial<Auto>) => admin && setA({ ...a, ...p });
  const word = tenant.appointment ? tenant.word : 'order';
  return (
    <>
      <div className="ux-head">
        <div><h1>Automation</h1><p>Reminders and follow-ups the bot sends by itself. Each one is re-checked before sending: opt-outs, replies, changes and quiet hours.</p></div>
        {admin && <div className="ux-head-r"><button className="ux-btn amber" disabled={!dirty || busy} onClick={() => void save()}>{busy ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</button></div>}
      </div>
      {!admin && <div className="ux-msg warn">Only an admin can change these settings.</div>}
      <div className="ux-2even" style={{ marginBottom: 16 }}>
        <section className="ux-card">
          <h2>Appointment reminders</h2>
          {tenant.appointment ? <>
            <Toggle on={a.reminder24h} onChange={(v) => set({ reminder24h: v })} title="24 hours before" sub="For bookings made more than a day ahead" />
            <Toggle on={a.reminder2h} onChange={(v) => set({ reminder2h: v })} title="2 hours before" sub="Cuts no-shows the most" />
            <Toggle on={a.noShowRebook} onChange={(v) => set({ noShowRebook: v })} title="Offer a new time after a no-show" sub="One friendly message, 30 minutes after you mark no-show" />
            <Toggle on={a.feedback} onChange={(v) => set({ feedback: v })} title="Thank-you after the visit" sub={`Sent ${dur(a.feedbackAfterMin)} after you mark attended, with your Google review link if set`} />
          </> : <p className="ux-small">Appointment reminders are for booking businesses. Order updates are sent by the ordering bot.</p>}
        </section>
        <section className="ux-card">
          <h2>Lead follow-ups</h2>
          <Toggle on={a.nudges} onChange={(v) => set({ nudges: v })} title="Nudge people who stop replying" sub={`If someone leaves a ${word} half-done. Stops when they reply, book or opt out.`} />
          {a.nudges && <div className="ux-form" style={{ marginTop: 10 }}>
            {[0, 1, 2].map((i) => (
              <label key={i}>{['First', 'Second', 'Last'][i]} nudge after
                <select value={a.nudgeAfterMin[i] ?? ''} disabled={!admin} onChange={(e) => { const v = [...a.nudgeAfterMin]; if (e.target.value) v[i] = Number(e.target.value); else v.splice(i); set({ nudgeAfterMin: v.filter(Boolean).sort((x, y) => x - y) }); }}>
                  {i > 0 && <option value="">Off</option>}
                  {[60, 120, 240, 1440, 2880, 4320, 10080].map((m) => <option key={m} value={m}>{dur(m)}</option>)}
                </select>
              </label>
            ))}
          </div>}
          <Toggle on={a.handoffAlert} onChange={(v) => set({ handoffAlert: v })} title="Alert owners on WhatsApp when someone asks for a person" sub="Sent to the owner numbers with a link to the chat" />
        </section>
      </div>
      <div className="ux-2even" style={{ marginBottom: 16 }}>
        <section className="ux-card">
          <h2>Quiet hours</h2><p className="sub">No automatic messages in this window (IST). Messages due then wait until it ends.</p>
          <div className="ux-form">
            <label>From<input type="time" value={a.quietStart} disabled={!admin} onChange={(e) => set({ quietStart: e.target.value })} /></label>
            <label>Until<input type="time" value={a.quietEnd} disabled={!admin} onChange={(e) => set({ quietEnd: e.target.value })} /></label>
          </div>
        </section>
        <section className="ux-card">
          <h2>WhatsApp rules</h2>
          <p className="sub">On the official Meta channel, messages more than 24 hours after the customer’s last message must use an approved template. PicAssist uses this one:</p>
          <div className="ux-form">
            <label>Template name<input value={a.metaTemplate} disabled={!admin} onChange={(e) => set({ metaTemplate: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} /></label>
            <label>Language code<input value={a.metaTemplateLang} disabled={!admin} onChange={(e) => set({ metaTemplateLang: e.target.value })} /></label>
          </div>
          <p className="ux-small" style={{ marginTop: 10 }}>{s.optedOut} opted out (replied STOP){s.noConsent ? ` · ${s.noConsent} added by staff without WhatsApp consent` : ''}. Neither group gets automatic messages.</p>
        </section>
      </div>
      <div className="ux-2even">
        <section className="ux-card">
          <h2>Scheduled <span className="ux-badge plain">{s.pending.length}</span></h2>
          <p className="sub">What the bot will send next.</p>
          <JobList jobs={s.pending} empty="Nothing scheduled right now." />
        </section>
        <section className="ux-card">
          <h2>Recently</h2><p className="sub">Sent, skipped (with the reason) and failed.</p>
          <JobList jobs={s.recent} empty="Nothing yet." />
        </section>
      </div>
      {toast.node}
    </>
  );
}

function JobList({ jobs, empty }: { jobs: Job[]; empty: string }) {
  if (!jobs.length) return <p className="ux-small">{empty}</p>;
  return (
    <div className="ux-list">{jobs.map((j) => (
      <div className="r" key={j.id}>
        <span className="grow"><b>{KIND[j.kind] || j.kind}{j.kind === 'nudge' ? ` #${j.step + 1}` : ''}</b><small>{j.name || phoneFmt(j.phone)}{j.ref ? ` · ${j.ref}` : ''} · {new Date(j.dueAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{j.result && j.status !== 'pending' ? ` · ${j.result}` : j.result ? ` · ${j.result}` : ''}</small></span>
        <span className="bz-chip" style={{ background: `${STATUS[j.status]?.[1] || '#64748B'}1a`, color: STATUS[j.status]?.[1] }}>{STATUS[j.status]?.[0] || j.status}</span>
      </div>
    ))}</div>
  );
}
