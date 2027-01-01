'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type AdminUser } from './api';

const MeCtx = createContext<AdminUser | null>(null);
export const useMe = () => useContext(MeCtx);

const NAV = [
  { href: '/superadmin', label: 'Dashboard', icon: <path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" /> },
  { href: '/superadmin/tenants', label: 'Tenants', icon: <path d="M4 4h16l1 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0l1-5zm1 8.7V20h5v-5h4v5h5v-7.3a4.9 4.9 0 0 1-4-.9 4.9 4.9 0 0 1-6 0 4.9 4.9 0 0 1-4 .9z" /> },
  { href: '/superadmin/settings', label: 'Settings', icon: <path d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.4-2.5 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.6a7.5 7.5 0 0 0-1.7 1l-2.5-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.4 2.5-1c.5.4 1.1.7 1.7 1l.4 2.5h4l.4-2.6c.6-.2 1.2-.6 1.7-1l2.5 1 2-3.4L19.4 13zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)" /> },
];

export default function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname() || '/superadmin';
  const [me, setMe] = useState<AdminUser | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api<{ admin: AdminUser | null }>('/auth')
      .then((r) => { if (r.admin) setMe(r.admin); else location.replace(`/superadmin/login?next=${encodeURIComponent(location.pathname)}`); })
      .catch(() => location.replace('/superadmin/login'));
  }, []);
  useEffect(() => setOpen(false), [path]);

  async function logout() {
    await api('/auth', { method: 'POST', body: { action: 'logout' } }).catch(() => {});
    location.replace('/superadmin/login');
  }

  if (!me) {
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#6B7194' }}>Loading…</div>;
  }

  const active = (href: string) => (href === '/superadmin' ? path === href : path.startsWith(href));

  return (
    <MeCtx.Provider value={me}>
      <div className={`ux-shell ${open ? 'open' : ''}`}>
        <aside className="ux-side" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="ux-brand"><i>✦</i><span>PicAssist<small>Super admin</small></span></div>
          <nav className="ux-nav">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={active(n.href) ? 'on' : ''}>
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{n.icon}</svg>{n.label}
              </Link>
            ))}
            <a href="/app/login" target="_blank" rel="noreferrer">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7l-5 3V6a2 2 0 0 1 2-2zm3 5v2h10V9H7zm0 4v2h7v-2H7z" /></svg>Business app ↗
            </a>
            <a href="/demo/whatsapp" target="_blank" rel="noreferrer">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 3v13h10V5H7zm5 14.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" /></svg>Simulator ↗
            </a>
          </nav>
          <div className="ux-side-foot">
            <span className="ux-avatar">{(me.name || me.username).slice(0, 1).toUpperCase()}</span>
            <div><b>{me.name || me.username}</b><small>{me.role === 'owner' ? 'Owner' : 'Admin'} · @{me.username}</small></div>
            <button onClick={logout} title="Sign out">Sign out</button>
          </div>
        </aside>
        <main className="ux-main">
          <button className="ux-btn ghost sm ux-burger" onClick={() => setOpen(true)} style={{ marginBottom: 14 }} aria-label="Open menu">☰ Menu</button>
          {children}
        </main>
      </div>
    </MeCtx.Provider>
  );
}
