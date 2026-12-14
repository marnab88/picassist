'use client';

import type { CSSProperties, ReactNode } from 'react';

export const C = {
  bg: '#070B1E', panel: 'rgba(20,27,58,0.72)', panel2: '#0F1534', line: '#2B3463', line2: '#3A4478',
  text: '#FFFFFF', soft: '#D6D9EE', mute: '#B8BDD9', dim: '#8C92B5',
  saffron: '#F5A524', mint: '#34D399', emerald: '#0E9F6E', red: '#F87171', blue: '#60A5FA',
};

const ICONS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  inbox: 'M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z',
  calendar: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
  users: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.9M15.5 3.1a3.5 3.5 0 0 1 0 6.8',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  check: 'M5 12l5 5L20 7',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  rupee: 'M6 4h12M6 9h12M14 20L7 13h2a4 4 0 0 0 0-9',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  plus: 'M12 5v14M5 12h14',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
  wa: 'M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12zM9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-1.8-1.8l.8-1-1-2z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  menu: 'M4 7h16M4 12h16M4 17h16',
};

export function Icon({ name, size = 18, color = 'currentColor', stroke = 2 }: { name: string; size?: number; color?: string; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      <path d={ICONS[name] || ICONS.spark} />
    </svg>
  );
}

export function Card({ children, style, title, action }: { children: ReactNode; style?: CSSProperties; title?: ReactNode; action?: ReactNode }) {
  return (
    <section style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 22, padding: 22, display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0, boxSizing: 'border-box', ...style }}>
      {(title || action) && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          {title && <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, letterSpacing: '-0.01em' }}>{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const CHIP: Record<string, [string, string]> = {
  confirmed: ['#34D399', 'Confirmed'], reminded: ['#60A5FA', 'Reminder sent'], pending: ['#F5A524', 'Awaiting payment'], completed: ['#8C92B5', 'Completed'],
  new: ['#F5A524', 'New'], contacted: ['#60A5FA', 'Contacted'], won: ['#34D399', 'Won'], lost: ['#F87171', 'Lost'],
  pia: ['#34D399', 'Pia replying'], human: ['#F87171', 'Needs you'], booked: ['#60A5FA', 'Booked'], lead: ['#F5A524', 'Lead'],
};

export function Chip({ status }: { status: string }) {
  const [col, label] = CHIP[status] || ['#8C92B5', status];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: col, background: `${col}1f`, border: `1px solid ${col}55`, borderRadius: 999, padding: '3px 10px', whiteSpace: 'nowrap' }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: col }} />{label}
    </span>
  );
}

export function Avatar({ name, src, size = 38 }: { name: string; src?: string | null; size?: number }) {
  if (src) return <img src={src} alt="" width={size} height={size} referrerPolicy="no-referrer" style={{ borderRadius: '50%', flex: 'none', objectFit: 'cover' }} />;
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
  const hues = ['#0E9F6E', '#F5A524', '#6366F1', '#EC4899', '#14B8A6', '#F97316'];
  const bg = hues[name.length % hues.length];
  return <span style={{ width: size, height: size, flex: 'none', borderRadius: '50%', background: bg, color: '#0B1028', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: size * 0.38 }}>{initials}</span>;
}

export const btn = (kind: 'primary' | 'ghost' | 'soft' = 'primary'): CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: 'inherit', fontWeight: 800, fontSize: 14,
  borderRadius: 999, padding: '11px 18px', cursor: 'pointer', textDecoration: 'none', whiteSpace: 'nowrap',
  ...(kind === 'primary' ? { background: C.saffron, color: '#0B1028', border: 'none' }
    : kind === 'ghost' ? { background: 'transparent', color: C.text, border: `1.5px solid ${C.line2}` }
      : { background: 'rgba(255,255,255,0.06)', color: C.soft, border: `1px solid ${C.line}` }),
});

export const input: CSSProperties = {
  width: '100%', boxSizing: 'border-box', background: C.panel2, border: `1.5px solid ${C.line}`, borderRadius: 12, color: C.text,
  padding: '12px 14px', fontFamily: 'inherit', fontSize: 14.5, outline: 'none',
};

export function Label({ text, children }: { text: string; children: ReactNode }) {
  return <label style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13, fontWeight: 700, color: C.soft, minWidth: 0 }}>{text}{children}</label>;
}
