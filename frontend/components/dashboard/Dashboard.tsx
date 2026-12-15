'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Pia from '../Pia';
import { API_URL, DEMO_MODE } from '@/lib/api';
import { clearSession, daysLeft, getSession, updateSession, type Session } from '@/lib/session';
import { INDUSTRY_LABEL, PLAN_INFO, sampleData, type Booking, type Convo, type Lead } from './data';
import { Avatar, C, Icon, btn } from './ui';
import Overview from './Overview';
import Inbox from './Inbox';
import Bookings from './Bookings';
import Leads from './Leads';
import TeachPia from './TeachPia';
import Settings from './Settings';

export type Tab = 'overview' | 'inbox' | 'bookings' | 'leads' | 'teach' | 'settings';
const TABS: [Tab, string, string][] = [
  ['overview', 'Overview', 'home'], ['inbox', 'Inbox', 'inbox'], ['bookings', 'Bookings', 'calendar'],
  ['leads', 'Leads', 'users'], ['teach', 'Teach Pia', 'spark'], ['settings', 'Settings', 'settings'],
];

export type Ctx = {
  s: Session;
  save: (patch: Partial<Session>, note?: string) => void;
  go: (t: Tab, convoId?: string) => void;
  toast: (msg: string) => void;
  convos: Convo[]; setConvos: (c: Convo[]) => void;
  bookings: Booking[]; setBookings: (b: Booking[]) => void;
  leads: Lead[]; setLeads: (l: Lead[]) => void;
  week: number[];
  openConvo: string | null;
  connectWhatsapp: () => void; connecting: boolean;
};

export default function Dashboard() {
  const router = useRouter();
  const [s, setS] = useState<Session | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [openConvo, setOpenConvo] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [connecting, setConnecting] = useState(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const sample = useMemo(() => (s ? sampleData(s.industry, s.business) : null), [s?.industry, s?.business]); // eslint-disable-line react-hooks/exhaustive-deps
  const [convos, setConvos] = useState<Convo[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  useEffect(() => {
    if (!sample) return;
    setConvos(sample.convos); setBookings(sample.bookings); setLeads(sample.leads);
  }, [sample]);

  // Who is logged in? No session means back to the login page.
  useEffect(() => {
    const session = getSession();
    if (!session) { router.replace('/login'); return; }
    setS(session);
    const fromHash = window.location.hash.slice(1) as Tab;
    if (TABS.some(([t]) => t === fromHash)) setTab(fromHash);

    // With the real API, refresh from the server and log out if the token is no longer valid.
    if (!DEMO_MODE && session.token) {
      fetch(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${session.token}`, Accept: 'application/json' } })
        .then(async (r) => {
          if (r.status === 401) { clearSession(); router.replace('/login'); return; }
          if (!r.ok) return;
          const d = (await r.json()).data;
          const b = d?.businesses?.[0];
          const next = updateSession({
            name: d?.user?.name || session.name, phone: d?.user?.phone || session.phone,
            ...(b ? { business: b.name, plan: b.plan || session.plan, trialEndsAt: b.trial_ends_at || session.trialEndsAt } : {}),
          });
          if (next) setS(next);
        })
        .catch(() => { /* offline: keep what we have */ });
    }
  }, [router]);

  const toast = useCallback((msg: string) => {
    setNote(msg);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(''), 2800);
  }, []);

  const save = useCallback((patch: Partial<Session>, msg?: string) => {
    const next = updateSession(patch);
    if (next) setS(next);
    if (msg) toast(msg);
  }, [toast]);

  const go = useCallback((t: Tab, convoId?: string) => {
    setTab(t);
    setOpenConvo(convoId ?? null);
    history.replaceState(null, '', `#${t}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Meta Embedded Signup goes here once the WhatsApp Business API app is approved; for now it is simulated.
  const connectWhatsapp = useCallback(() => {
    if (!s?.whatsapp) { go('settings'); toast('Add your WhatsApp number first.'); return; }
    setConnecting(true);
    setTimeout(() => { setConnecting(false); save({ whatsappConnected: true }, 'WhatsApp number connected.'); }, 2200);
  }, [s?.whatsapp, go, save, toast]);

  const logout = () => {
    if (!DEMO_MODE && s?.token) {
      fetch(`${API_URL}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${s.token}`, Accept: 'application/json' } }).catch(() => {});
    }
    clearSession();
    router.replace('/login');
  };

  if (!s || !sample) {
    return (
      <div className="page-dark" style={{ minHeight: '100vh', background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.mute, fontFamily: 'inherit' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}><div className="su-float"><Pia mood="thinking" size={110} /></div>Opening your dashboard…</div>
      </div>
    );
  }

  const ctx: Ctx = {
    s, save, go, toast, convos, setConvos, bookings, setBookings, leads, setLeads, week: sample.week, openConvo, connectWhatsapp, connecting,
  };
  const left = daysLeft(s.trialEndsAt);
  const plan = PLAN_INFO[s.plan] || PLAN_INFO.growth;
  const needsYou = convos.filter((c) => c.status === 'human').length;

  return (
    <div className="page-dark db-shell" style={{ minHeight: '100vh', background: C.bg, color: C.text, fontFamily: "var(--font-jakarta), 'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <aside className="db-side">
        <a href="/" className="db-logo" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: C.text }}>
          <svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true"><path d="M32 6 C50 6 58 14 58 30 C58 46 50 54 32 54 C28 54 24.5 53.6 21.5 52.8 L10 58.5 L12.5 47.5 C8 43 6 37.5 6 30 C6 14 14 6 32 6 Z" fill="#FFFFFF" /><path d="M31 16 C32.4 25.6 34.4 27.6 44 29 C34.4 30.4 32.4 32.4 31 42 C29.6 32.4 27.6 30.4 18 29 C27.6 27.6 29.6 25.6 31 16 Z" fill="#0E9F6E" /><path d="M44 13 C44.5 16.5 45.5 17.5 49 18 C45.5 18.5 44.5 19.5 44 23 C43.5 19.5 42.5 18.5 39 18 C42.5 17.5 43.5 16.5 44 13 Z" fill="#F5A524" /></svg>
          <span style={{ fontSize: 23, fontWeight: 800, letterSpacing: '-0.035em' }}>P<span style={{ position: 'relative', display: 'inline-block' }}>ı<span style={{ position: 'absolute', left: '50%', top: '0.2em', width: '0.17em', height: '0.17em', marginLeft: '-0.085em', borderRadius: '50%', background: C.saffron }} /></span>c<span style={{ color: '#6EE7B7' }}>Assist</span></span>
        </a>

        <div className="db-biz" style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.04)', border: `1px solid ${C.line}`, borderRadius: 14, padding: '10px 12px' }}>
          <span style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(245,165,36,0.15)', color: C.saffron, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{s.business[0]?.toUpperCase()}</span>
          <span style={{ minWidth: 0, lineHeight: 1.3 }}><strong style={{ display: 'block', fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.business}</strong><span style={{ fontSize: 12, color: C.dim }}>{INDUSTRY_LABEL[s.industry] || 'Business'}{s.city ? ` · ${s.city}` : ''}</span></span>
        </div>

        <nav className="db-nav" aria-label="Dashboard">
          {TABS.map(([t, label, icon]) => (
            <button key={t} type="button" onClick={() => go(t)} className={`db-navbtn${tab === t ? ' on' : ''}`} aria-current={tab === t ? 'page' : undefined}>
              <Icon name={icon} size={18} />{label}
              {t === 'inbox' && needsYou > 0 && <span style={{ marginLeft: 'auto', background: C.red, color: '#fff', fontSize: 11, fontWeight: 800, borderRadius: 999, padding: '2px 7px' }}>{needsYou}</span>}
            </button>
          ))}
        </nav>

        <a href="/owner" className="db-navbtn" style={{ textDecoration: 'none', border: `1px solid ${C.line}` }}><Icon name="wa" size={18} />WhatsApp orders</a>

        <div className="db-plan" style={{ marginTop: 'auto', background: 'linear-gradient(160deg, rgba(245,165,36,0.18), rgba(14,159,110,0.12))', border: `1px solid ${C.line}`, borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.12em', color: C.saffron }}>{plan.name.toUpperCase()} · FREE TRIAL</span>
          <strong style={{ fontSize: 15 }}>{left} {left === 1 ? 'day' : 'days'} left</strong>
          <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${Math.min(100, ((14 - left) / 14) * 100)}%`, background: C.saffron }} /></div>
          <button type="button" onClick={() => go('settings')} style={{ ...btn('primary'), padding: '9px 14px', fontSize: 13 }}>Choose a plan</button>
        </div>

        <div className="db-user" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar name={s.name} src={s.avatar} size={36} />
          <span style={{ minWidth: 0, flex: 1, lineHeight: 1.3 }}><strong style={{ display: 'block', fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</strong><span style={{ display: 'block', fontSize: 12, color: C.dim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.email}</span></span>
          <button type="button" onClick={logout} title="Log out" aria-label="Log out" style={{ background: 'none', border: 'none', color: C.mute, cursor: 'pointer', padding: 6 }}><Icon name="logout" /></button>
        </div>
      </aside>

      <main className="db-main">
        {DEMO_MODE && (
          <div style={{ fontSize: 12.5, color: C.dim, textAlign: 'right' }}>Demo workspace: changes are saved in this browser only.</div>
        )}
        {tab === 'overview' && <Overview ctx={ctx} />}
        {tab === 'inbox' && <Inbox ctx={ctx} />}
        {tab === 'bookings' && <Bookings ctx={ctx} />}
        {tab === 'leads' && <Leads ctx={ctx} />}
        {tab === 'teach' && <TeachPia ctx={ctx} />}
        {tab === 'settings' && <Settings ctx={ctx} logout={logout} />}
      </main>

      {note && (
        <div role="status" className="su-step" style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 50, background: '#FFFFFF', color: '#0B1028', fontWeight: 700, fontSize: 14, borderRadius: 999, padding: '12px 20px', boxShadow: '0 12px 40px rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icon name="check" color={C.emerald} stroke={3} />{note}
        </div>
      )}
    </div>
  );
}

/** Page heading used by every tab. */
export function Heading({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={{ margin: 0, fontSize: 'clamp(24px, 3vw, 30px)', fontWeight: 800, letterSpacing: '-0.03em' }}>{title}</h1>
        {sub && <p style={{ margin: '6px 0 0', fontSize: 15, color: C.mute }}>{sub}</p>}
      </div>
      {right}
    </div>
  );
}
