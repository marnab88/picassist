import type { ReactNode } from 'react';
import Pia, { type Mood } from '../Pia';
import Logo from '../Logo';

/** Dark, animated frame shared by the login, forgot-password and reset-password pages (matches the signup page). */
export default function AuthShell({
  eyebrow,
  title,
  accent,
  intro,
  points,
  mood,
  tip,
  topRight,
  children,
}: {
  eyebrow: string;
  title: string;
  accent: string;
  intro: string;
  points: string[];
  mood: Mood;
  tip: string;
  topRight: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className="page-dark"
      style={{
        position: 'relative', overflow: 'hidden', minHeight: '100vh', background: '#070B1E', color: '#FFFFFF',
        backgroundImage: 'radial-gradient(#1A2150 1px, transparent 1px)', backgroundSize: '26px 26px',
      }}
    >
      <div className="su-blob" style={{ width: 420, height: 420, left: -120, top: -100, background: '#1E3A8A' }} />
      <div className="su-blob" style={{ width: 360, height: 360, right: -80, bottom: -60, background: '#B45309', animationDelay: '-5s', opacity: 0.35 }} />
      <div className="su-blob" style={{ width: 300, height: 300, left: '45%', top: '30%', background: '#047857', animationDelay: '-9s', opacity: 0.3 }} />

      <div style={{ position: 'relative', maxWidth: 1120, margin: '0 auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 28 }}>
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <a href="/" aria-label="PicAssist home" style={{ textDecoration: 'none' }}>
            <Logo size={48} dark />
          </a>
          <span style={{ fontSize: 14, color: '#B8BDD9' }}>{topRight}</span>
        </header>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'stretch' }}>
          <aside
            style={{
              flex: '1 1 340px', minWidth: 0, position: 'relative', overflow: 'hidden', background: 'rgba(20,27,58,0.7)',
              border: '1px solid #2B3463', borderRadius: 28, padding: '36px 30px', display: 'flex', flexDirection: 'column', gap: 22,
            }}
          >
            <div className="su-orbit" style={{ position: 'absolute', right: -150, bottom: -150, width: 380, height: 380, borderRadius: '50%', border: '1.5px dashed #2B3463' }}>
              <span style={{ position: 'absolute', top: '50%', left: -6, width: 12, height: 12, borderRadius: '50%', background: '#F5A524' }} />
            </div>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#F5A524' }}>{eyebrow}</p>
            <h1 style={{ margin: 0, fontSize: 36, lineHeight: 1.1, fontWeight: 800, letterSpacing: '-0.03em' }}>
              {title} <span style={{ fontStyle: 'italic', color: '#F5A524' }}>{accent}</span>
            </h1>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: '#B8BDD9' }}>{intro}</p>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 12 }}>
              {points.map((p) => (
                <li key={p} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14.5, lineHeight: 1.5, color: '#E4E6F3' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', marginTop: 2 }}>
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                  <span>{p}</span>
                </li>
              ))}
            </ul>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', gap: 10, marginTop: 'auto' }}>
              <div className="su-float" style={{ flex: 'none' }}>
                <Pia mood={mood} size={120} />
              </div>
              <div style={{ background: '#FFFFFF', color: '#0B1028', borderRadius: '16px 16px 16px 4px', padding: '12px 14px', fontSize: 13.5, lineHeight: 1.45, marginBottom: 34 }}>
                {tip}
              </div>
            </div>
          </aside>

          <main
            style={{
              flex: '999 1 440px', minWidth: 0, background: 'rgba(13,19,48,0.82)', border: '1px solid #2B3463', borderRadius: 28,
              padding: '44px 40px 36px', display: 'flex', flexDirection: 'column', justifyContent: 'center',
            }}
          >
            <div style={{ width: '100%', maxWidth: 440, margin: '0 auto' }}>{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
