'use client';

import { useEffect, useState } from 'react';
import { bapi, type Me } from './bapi';
import BizShell from './BizShell';
import Overview from './Overview';
import BizLanding from './BizLanding';

/** /app: the dashboard for a signed-in team member, the public features page with log in / sign up for everyone else. */
export default function AppHome() {
  const [state, setState] = useState<'loading' | 'in' | 'out'>('loading');
  useEffect(() => { bapi<Me>('/auth').then((m) => setState(m.user ? 'in' : 'out')).catch(() => setState('out')); }, []);
  if (state === 'loading') return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#6B7194', background: '#0B1028' }}>Loading…</div>;
  if (state === 'in') return <BizShell><Overview /></BizShell>;
  return <BizLanding />;
}
