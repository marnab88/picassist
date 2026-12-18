'use client';

import { useId, type ReactNode } from 'react';

/** Animated icons for each business type. Animations run while `animate` is true (the selected card, or on hover). */
type P = { size?: number; animate?: boolean };

function Wrap({ size = 64, animate = true, label, children }: P & { label: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={label} className={`biz-icon${animate ? ' is-on' : ''}`}>
      {children}
    </svg>
  );
}

export function LaundryIcon(p: P) {
  const clip = useId().replace(/:/g, '');
  return (
    <Wrap {...p} label="Laundry">
      <rect x="9" y="5" width="46" height="54" rx="9" fill="#EAF4FF" stroke="#2563EB" strokeWidth="2.5" />
      <line x1="9" y1="17" x2="55" y2="17" stroke="#2563EB" strokeWidth="2.5" />
      <circle cx="17" cy="11" r="2.3" fill="#2563EB" />
      <circle cx="24" cy="11" r="2.3" fill="#38BDF8" className="bi-blink" />
      <rect x="38" y="9" width="11" height="4" rx="2" fill="#93C5FD" />
      <circle cx="32" cy="38" r="15" fill="#FFFFFF" stroke="#2563EB" strokeWidth="2.5" />
      <clipPath id={clip}><circle cx="32" cy="38" r="12.5" /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <g className="bi-wave">
          <path d="M4 40 q6 -4 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 V56 H4 Z" fill="#38BDF8" opacity="0.55" />
        </g>
        <g className="bi-spin">
          <path d="M26 31 l4 -2 h4 l4 2 -2 4 -2 -1 v7 h-6 v-7 l-2 1 z" fill="#F5A524" />
          <rect x="31" y="42" width="7" height="4" rx="2" fill="#EC4899" />
          <circle cx="25" cy="42" r="2.5" fill="#34D399" />
        </g>
      </g>
      <circle cx="32" cy="38" r="12.5" fill="none" stroke="#BFDBFE" strokeWidth="1.5" />
      <g className="bi-bubbles" fill="#7DD3FC">
        <circle cx="50" cy="24" r="2" /><circle cx="55" cy="30" r="1.4" /><circle cx="47" cy="31" r="1.2" />
      </g>
    </Wrap>
  );
}

export function GroceryIcon(p: P) {
  return (
    <Wrap {...p} label="Grocery">
      <g className="bi-speed" stroke="#FDE68A" strokeWidth="2.5" strokeLinecap="round">
        <line x1="2" y1="28" x2="8" y2="28" /><line x1="0" y1="36" x2="7" y2="36" /><line x1="3" y1="44" x2="8" y2="44" />
      </g>
      <g className="bi-hop">
        <rect x="21" y="16" width="11" height="12" rx="2" fill="#F59E0B" />
        <rect x="23" y="18" width="7" height="3" rx="1" fill="#FEF3C7" />
        <rect x="34" y="9" width="7" height="19" rx="3" fill="#34D399" />
        <rect x="35.5" y="6" width="4" height="4" rx="1" fill="#059669" />
        <circle cx="46" cy="22" r="5.5" fill="#EF4444" />
        <path d="M46 16 q2 -3 4 -2" stroke="#16A34A" strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
      <path d="M8 14 h7 l6 30 h30 l5 -18 H18" fill="none" stroke="#F5A524" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 26 h37 l-5 18 H21 Z" fill="#F5A524" opacity="0.18" />
      <g className="bi-wheel" style={{ transformOrigin: '25px 52px' }}>
        <circle cx="25" cy="52" r="4.5" fill="#1F2937" /><line x1="25" y1="48" x2="25" y2="56" stroke="#9CA3AF" strokeWidth="1.5" />
      </g>
      <g className="bi-wheel" style={{ transformOrigin: '47px 52px' }}>
        <circle cx="47" cy="52" r="4.5" fill="#1F2937" /><line x1="47" y1="48" x2="47" y2="56" stroke="#9CA3AF" strokeWidth="1.5" />
      </g>
    </Wrap>
  );
}

export function VegetablesIcon(p: P) {
  return (
    <Wrap {...p} label="Vegetables and fruits">
      <g className="bi-sway" style={{ transformOrigin: '22px 36px' }}>
        <path d="M18 36 l6 -24 l5 24 z" fill="#F97316" />
        <path d="M21 26 h5 M20.5 31 h6" stroke="#C2410C" strokeWidth="1.4" />
        <path d="M24 12 q-5 -6 -9 -5 M24 12 q0 -7 4 -9 M24 12 q5 -5 9 -3" stroke="#16A34A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </g>
      <g className="bi-sway2" style={{ transformOrigin: '42px 36px' }}>
        <rect x="40" y="26" width="4" height="10" rx="1.5" fill="#65A30D" />
        <circle cx="37" cy="22" r="6" fill="#22C55E" /><circle cx="46" cy="21" r="6.5" fill="#16A34A" /><circle cx="42" cy="15" r="6" fill="#4ADE80" />
      </g>
      <g className="bi-bob">
        <circle cx="32" cy="33" r="7" fill="#EF4444" />
        <path d="M29 26.5 l3 2 3 -2 -1 3 2 1 -4 0 -3 0 2 -1 z" fill="#15803D" />
        <ellipse cx="30" cy="31" rx="2" ry="1.3" fill="#FCA5A5" />
      </g>
      <path d="M8 36 h48 l-5 21 a3 3 0 0 1 -3 2 H16 a3 3 0 0 1 -3 -2 z" fill="#D9A066" stroke="#92400E" strokeWidth="2" />
      <path d="M12 43 h40 M14 50 h36" stroke="#92400E" strokeWidth="1.6" opacity="0.6" />
      <path d="M22 36 l-2 21 M32 36 v21 M42 36 l2 21" stroke="#92400E" strokeWidth="1.4" opacity="0.5" />
    </Wrap>
  );
}

export function SalonIcon(p: P) {
  return (
    <Wrap {...p} label="Salon">
      <g className="bi-snip-a">
        <path d="M32 30 L52 10" stroke="#94A3B8" strokeWidth="5" strokeLinecap="round" />
        <path d="M32 30 L52 10" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M32 30 L22 42" stroke="#EC4899" strokeWidth="4" strokeLinecap="round" />
        <circle cx="18" cy="47" r="6.5" fill="none" stroke="#EC4899" strokeWidth="3.5" />
      </g>
      <g className="bi-snip-b">
        <path d="M32 30 L12 10" stroke="#94A3B8" strokeWidth="5" strokeLinecap="round" />
        <path d="M32 30 L12 10" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M32 30 L42 42" stroke="#DB2777" strokeWidth="4" strokeLinecap="round" />
        <circle cx="46" cy="47" r="6.5" fill="none" stroke="#DB2777" strokeWidth="3.5" />
      </g>
      <circle cx="32" cy="30" r="2.6" fill="#FDF2F8" stroke="#BE185D" strokeWidth="1.5" />
      <g fill="#F9A8D4">
        <path className="bi-twinkle" d="M54 30 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2 z" />
        <path className="bi-twinkle2" d="M8 28 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1 z" />
        <path className="bi-twinkle" d="M33 52 l0.9 2 2 0.9 -2 0.9 -0.9 2 -0.9 -2 -2 -0.9 2 -0.9 z" />
      </g>
    </Wrap>
  );
}

export function GymIcon(p: P) {
  return (
    <Wrap {...p} label="Gym">
      <g className="bi-lift">
        <rect x="14" y="27" width="36" height="6" rx="3" fill="#94A3B8" />
        <rect x="7" y="18" width="8" height="24" rx="2.5" fill="#EF4444" />
        <rect x="2.5" y="22" width="5.5" height="16" rx="2" fill="#B91C1C" />
        <rect x="49" y="18" width="8" height="24" rx="2.5" fill="#EF4444" />
        <rect x="56" y="22" width="5.5" height="16" rx="2" fill="#B91C1C" />
        <rect x="28" y="25.5" width="8" height="9" rx="2" fill="#475569" />
      </g>
      <g className="bi-drop" fill="#38BDF8">
        <path d="M20 46 q2 3 0 5 q-2 -2 0 -5 z" /><path d="M44 48 q2 3 0 5 q-2 -2 0 -5 z" />
      </g>
      <rect x="10" y="57" width="44" height="3" rx="1.5" fill="#334155" opacity="0.6" />
    </Wrap>
  );
}

export function OtherIcon(p: P) {
  return (
    <Wrap {...p} label="Any business">
      <rect x="10" y="26" width="44" height="32" rx="3" fill="#F5F3FF" stroke="#7C3AED" strokeWidth="2.4" />
      <rect x="15" y="36" width="15" height="22" rx="2" fill="#C4B5FD" stroke="#7C3AED" strokeWidth="2" />
      <circle cx="27" cy="47" r="1.3" fill="#7C3AED" />
      <g className="bi-sign">
        <rect x="35" y="35" width="15" height="9" rx="2" fill="#10B981" />
        <text x="42.5" y="41.8" textAnchor="middle" fontSize="5.4" fontWeight="800" fill="#FFFFFF" fontFamily="system-ui, sans-serif">OPEN</text>
      </g>
      <rect x="35" y="48" width="15" height="6" rx="1.5" fill="#DDD6FE" />
      <g className="bi-awning">
        <path d="M6 16 h52 l-3 12 H9 Z" fill="#8B5CF6" />
        <path d="M14.7 16 l-1.6 12 h8.6 l0.9 -12 z M32 16 l0 12 h8.6 l-0.9 -12 z M49.3 16 l1.6 12 h3.1 l-3 -12 z" fill="#FFFFFF" opacity="0.9" />
        <path d="M9 28 q4.3 4 8.6 0 q4.3 4 8.6 0 q4.3 4 8.6 0 q4.3 4 8.6 0 q4.3 4 8.6 0 q3 3 3 0" fill="#8B5CF6" />
      </g>
      <rect x="8" y="10" width="48" height="7" rx="3" fill="#6D28D9" />
      <g fill="#FBBF24">
        <path className="bi-twinkle" d="M58 6 l1.1 2.6 2.6 1.1 -2.6 1.1 -1.1 2.6 -1.1 -2.6 -2.6 -1.1 2.6 -1.1 z" />
        <path className="bi-twinkle2" d="M5 33 l0.9 2.1 2.1 0.9 -2.1 0.9 -0.9 2.1 -0.9 -2.1 -2.1 -0.9 2.1 -0.9 z" />
      </g>
    </Wrap>
  );
}

export const BIZ = {
  laundry: { Icon: LaundryIcon, label: 'Laundry', tag: 'Pickup, wash, deliver', color: '#3B82F6' },
  grocery: { Icon: GroceryIcon, label: 'Grocery', tag: 'Cart and home delivery', color: '#F5A524' },
  vegetables: { Icon: VegetablesIcon, label: 'Vegetables', tag: 'Fresh daily orders', color: '#22C55E' },
  salon: { Icon: SalonIcon, label: 'Salon', tag: 'Appointments, home service', color: '#EC4899' },
  gym: { Icon: GymIcon, label: 'Gym', tag: 'Trials and memberships', color: '#EF4444' },
  other: { Icon: OtherIcon, label: 'Other Business', tag: 'Works for any business', color: '#8B5CF6' },
} as const;
