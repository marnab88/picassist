'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Day, LogEntry, TenantStatus } from './api';

export const PLAN_INFO = { starter: { name: 'Starter', price: 1299 }, growth: { name: 'Growth', price: 3499 }, pro: { name: 'Pro', price: 8999 } } as const;

export const BIZ: Record<string, { label: string; emoji: string; color: string }> = {
  laundry: { label: 'Laundry', emoji: '🧺', color: '#3B6BF5' },
  grocery: { label: 'Grocery', emoji: '🛒', color: '#0E9F6E' },
  vegetables: { label: 'Vegetables', emoji: '🥬', color: '#22A34A' },
  salon: { label: 'Salon', emoji: '💇', color: '#E0457B' },
  gym: { label: 'Gym', emoji: '🏋️', color: '#F2711C' },
  other: { label: 'Other business', emoji: '🏪', color: '#8B5CF6' },
  clinic: { label: 'Clinic', emoji: '🩺', color: '#0EA5E9' },
  coaching: { label: 'Coaching institute', emoji: '🎓', color: '#F59E0B' },
  realestate: { label: 'Real estate', emoji: '🏠', color: '#10B981' },
};

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const num = (n: number) => n.toLocaleString('en-IN');

export function when(iso: string | null | undefined, withTime = false) {
  if (!iso) return '–';
  const d = new Date(iso);
  return withTime
    ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function ago(iso: string | null | undefined) {
  if (!iso) return 'never';
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function daysLeft(iso: string | null) {
  if (!iso) return null;
  return Math.ceil((Date.parse(iso) - Date.now()) / 864e5);
}

export function StatusBadge({ s }: { s: TenantStatus }) { return <span className={`ux-badge ${s}`}>{s}</span>; }

export function BizIcon({ t, size = 34 }: { t: string; size?: number }) {
  const b = BIZ[t] || BIZ.other;
  return <i style={{ background: `${b.color}1a`, color: b.color, width: size, height: size }} aria-hidden="true">{b.emoji}</i>;
}

export function Kpi({ label, value, foot, icon, color }: { label: string; value: ReactNode; foot?: ReactNode; icon: string; color: string }) {
  return (
    <div className="ux-kpi">
      <div className="lbl"><i style={{ background: `${color}1a`, color }}>{icon}</i>{label}</div>
      <div className="val">{value}</div>
      {foot && <div className="foot">{foot}</div>}
    </div>
  );
}

export function DayChart({ days }: { days: Day[] }) {
  const max = Math.max(1, ...days.map((d) => d.in + d.out + d.orders));
  return (
    <>
      <div className="ux-chart" role="img" aria-label="Messages and orders over the last 14 days">
        {days.map((d) => (
          <div className="ux-bar" key={d.day} title={`${d.day}: ${d.in} in, ${d.out} out, ${d.orders} orders${d.err ? `, ${d.err} errors` : ''}`}>
            <div className="stack">
              <div className="seg in" style={{ height: `${(d.in / max) * 100}%` }} />
              <div className="seg out" style={{ height: `${(d.out / max) * 100}%` }} />
              <div className="seg orders" style={{ height: `${(d.orders / max) * 100}%` }} />
            </div>
            <small>{new Date(`${d.day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric' })}</small>
          </div>
        ))}
      </div>
      <div className="ux-legend">
        <span style={{ ['--c' as string]: '#3B6BF5' }}>Messages in</span>
        <span style={{ ['--c' as string]: '#9DB3FA' }}>Replies out</span>
        <span style={{ ['--c' as string]: '#F5A524' }}>New orders</span>
      </div>
    </>
  );
}

export function LogList({ log, showTenant = false }: { log: LogEntry[]; showTenant?: boolean }) {
  if (!log.length) return <div className="ux-empty"><b>No messages yet</b>Messages appear here as soon as WhatsApp delivers them.</div>;
  return (
    <div className="ux-log">
      {log.map((l, i) => (
        <div key={i} className={`ux-log-row ${l.dir}`}>
          <span className="t">{new Date(l.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}<br /><small>{new Date(l.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></span>
          <span className="d">{l.dir === 'in' ? '↓ In' : l.dir === 'out' ? '↑ Out' : '⚠ Error'}</span>
          <span className="p">{l.phone}{showTenant && l.tenantName ? <><br /><small>{l.tenantName}</small></> : null}</span>
          <span className="x">{l.text}</span>
        </div>
      ))}
    </div>
  );
}

export function useToast() {
  const [t, setT] = useState<{ text: string; err?: boolean } | null>(null);
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), 3200); return () => clearTimeout(h); }, [t]);
  const node = t ? <div className={`ux-toast ${t.err ? 'err' : ''}`} role="status">{t.text}</div> : null;
  const ok = useCallback((text: string) => setT({ text }), []);
  const err = useCallback((text: string) => setT({ text, err: true }), []);
  return { node, ok, err };
}

export function Modal({ title, sub, children, onClose }: { title: string; sub?: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="ux-modal-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ux-modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>{sub && <p>{sub}</p>}
        {children}
      </div>
    </div>
  );
}

export function Skeleton({ h = 120 }: { h?: number }) { return <div className="ux-skel" style={{ height: h }} />; }
