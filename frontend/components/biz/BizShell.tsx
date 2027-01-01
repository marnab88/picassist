'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { bapi, type Me, type Role } from './bapi';

type Full = { user: NonNullable<Me['user']>; tenant: NonNullable<Me['tenant']> };
const Ctx = createContext<Full | null>(null);
export const useBiz = () => useContext(Ctx)!;

const I = {
  home: <path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" />,
  inbox: <path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7l-5 3V6a2 2 0 0 1 2-2zm3 5v2h10V9H7zm0 4v2h7v-2H7z" />,
  leads: <path d="M3 5h4v14H3V5zm7 0h4v9h-4V5zm7 0h4v6h-4V5z" />,
  cal: <path d="M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zm-2 8h14v10H5V10zm2 2v3h3v-3H7z" />,
  setup: <path d="M4 6h10v2H4V6zm0 5h16v2H4v-2zm0 5h10v2H4v-2zm13-10h3v2h-3V6zm0 10h3v2h-3v-2z" />,
  auto: <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm1 5v5.4l4 2.4-1 1.7-5-3V7h2z" />,
  team: <path d="M9 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm7 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zM2 20c0-3.3 3.1-6 7-6s7 2.7 7 6v1H2v-1zm14.5-5.9c3 .4 5.5 2.5 5.5 5.9v1h-4v-1c0-2.3-.6-4.3-1.5-5.9z" />,
};

export default function BizShell({ children }: { children: ReactNode }) {
  const path = usePathname() || '/app';
  const [me, setMe] = useState<Full | null>(null);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    bapi<Me>('/auth').then((r) => {
      if (r.user && r.tenant) setMe({ user: r.user, tenant: r.tenant });
      else location.replace(`/app/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    }).catch(() => location.replace('/app/login'));
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!me || me.user.role === 'staff') return;
    const load = () => bapi<{ conversations: { unread: number; owner: string; lastDir: string; ownerUser: string | null }[] }>('/inbox')
      .then((r) => setUnread(r.conversations.filter((c) => c.owner === 'human' && (c.lastDir === 'in' || c.ownerUser === 'bot')).length)).catch(() => {});
    void load();
    const h = setInterval(load, 20000);
    return () => clearInterval(h);
  }, [me]);

  if (!me) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#6B7194' }}>Loading…</div>;

  const role: Role = me.user.role;
  const nav = [
    { href: '/app', label: 'Overview', icon: I.home, roles: ['admin', 'receptionist', 'staff'] },
    { href: '/app/inbox', label: 'Inbox', icon: I.inbox, roles: ['admin', 'receptionist'], badge: unread },
    { href: '/app/leads', label: 'Leads', icon: I.leads, roles: ['admin', 'receptionist'] },
    { href: '/app/calendar', label: 'Calendar', icon: I.cal, roles: ['admin', 'receptionist', 'staff'] },
    { href: '/app/setup', label: 'Services & staff', icon: I.setup, roles: ['admin'] },
    { href: '/app/automation', label: 'Automation', icon: I.auto, roles: ['admin', 'receptionist'] },
    { href: '/app/team', label: 'Team', icon: I.team, roles: ['admin'] },
  ].filter((n) => n.roles.includes(role));
  const active = (href: string) => (href === '/app' ? path === href : path.startsWith(href));

  async function logout() {
    await bapi('/auth', { method: 'POST', body: { action: 'logout' } }).catch(() => {});
    location.replace(me?.user.impersonatedBy ? '/superadmin/tenants' : '/app');
  }

  return (
    <Ctx.Provider value={me}>
      <div className={`ux-shell bz-shell ${open ? 'open' : ''}`}>
        <aside className="ux-side" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="ux-brand"><i>✦</i><span style={{ minWidth: 0 }}>{me.tenant.businessName}<small>{me.tenant.label} · PicAssist</small></span></div>
          <nav className="ux-nav">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={active(n.href) ? 'on' : ''}>
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{n.icon}</svg>{n.label}
                {n.badge ? <span className="bz-navbadge">{n.badge}</span> : null}
              </Link>
            ))}
          </nav>
          <div className="ux-side-foot">
            <span className="ux-avatar">{(me.user.name || me.user.username).slice(0, 1).toUpperCase()}</span>
            <div><b>{me.user.name}</b><small>{role === 'admin' ? 'Admin' : role === 'receptionist' ? 'Receptionist' : 'Staff'}</small></div>
            <button onClick={logout}>{me.user.impersonatedBy ? 'Exit' : 'Sign out'}</button>
          </div>
        </aside>
        <main className="ux-main">
          {me.user.impersonatedBy && <div className="bz-support">🛟 Support session as <b>{me.tenant.businessName}</b>, opened by @{me.user.impersonatedBy}. Changes are recorded under your name.</div>}
          {me.tenant.selfSignup && !me.tenant.connected && role !== 'staff' && (
            <div className="bz-welcome">
              <div>
                <b>👋 Welcome to PicAssist! Your WhatsApp number is not connected yet.</b>
                Our team will contact you on WhatsApp to connect it. Meanwhile, add your services and staff{me.tenant.trialEndsAt ? `. Your free trial runs until ${new Date(me.tenant.trialEndsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}.
              </div>
              <div className="bz-welcome-act">
              {role === 'admin' && <Link href="/app/setup" className="ux-btn sm">Set up services</Link>}
              <a className="ux-btn amber sm" href="https://wa.me/917978742766?text=Hi%2C%20please%20connect%20WhatsApp%20for%20my%20PicAssist%20account" target="_blank" rel="noopener noreferrer">WhatsApp us</a>
              </div>
            </div>
          )}
          {me.tenant.status === 'suspended' && <div className="ux-msg err">This account is suspended, so the WhatsApp bot is not replying. Please contact PicAssist.</div>}
          <button className="ux-btn ghost sm ux-burger" onClick={() => setOpen(true)} style={{ marginBottom: 14 }} aria-label="Open menu">☰ Menu</button>
          {children}
        </main>
      </div>
    </Ctx.Provider>
  );
}
