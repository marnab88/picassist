'use client';

import { useState, type ChangeEvent, type ReactNode } from 'react';

export const labelStyle = { display: 'flex', flexDirection: 'column' as const, gap: 7, fontSize: 13.5, fontWeight: 600, color: '#D6D9EE' };

export function Field({ label, type = 'text', value, onChange, placeholder, autoComplete, right }: {
  label: string; type?: string; value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string; right?: ReactNode;
}) {
  return (
    <label style={labelStyle}>
      <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>{label}{right}</span>
      <input
        className="su-in"
        type={type}
        value={value}
        autoComplete={autoComplete}
        placeholder={placeholder}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Password input with a show/hide eye button. */
export function PasswordField({ label, value, onChange, placeholder, autoComplete, right }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string; right?: ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label style={labelStyle}>
      <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>{label}{right}</span>
      <span style={{ position: 'relative', display: 'block' }}>
        <input
          className="su-in"
          type={visible ? 'text' : 'password'}
          value={value}
          autoComplete={autoComplete}
          placeholder={placeholder}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
          style={{ paddingRight: 52 }}
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', width: 40, height: 40, border: 'none', borderRadius: 10, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8C92B5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {visible ? null : <path d="M4 4l16 16" />}
          </svg>
        </button>
      </span>
    </label>
  );
}

export function StrengthMeter({ password }: { password: string }) {
  const p = password;
  const score = (p.length >= 8 ? 1 : 0) + (/[0-9]/.test(p) && /[a-zA-Z]/.test(p) ? 1 : 0) + (/[^a-zA-Z0-9]/.test(p) || p.length >= 12 ? 1 : 0);
  const col = ['#F87171', '#F5A524', '#34D399'][Math.max(0, score - 1)];
  const bars = [p.length ? col : '#2B3463', score >= 2 ? col : '#2B3463', score >= 3 ? col : '#2B3463'];
  const label = !p.length ? 'Use letters, numbers and a symbol' : ['Too short', 'Okay', 'Good', 'Strong'][score];
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ display: 'flex', gap: 4 }}>
        {bars.map((b, i) => (
          <span key={i} style={{ flex: 1, height: 4, borderRadius: 4, background: b, transition: 'background 0.3s' }} />
        ))}
      </span>
      <span style={{ fontSize: 12, color: '#8C92B5' }}>{label}</span>
    </span>
  );
}

export function ErrorText({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p key={message} className="su-shake" role="alert" style={{ margin: 0, fontSize: 14, fontWeight: 600, color: '#FCA5A5' }}>
      {message}
    </p>
  );
}

export function PrimaryButton({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <button
      type="submit"
      disabled={busy}
      style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, background: '#F5A524', color: '#0B1028', border: 'none', borderRadius: 999, padding: 16, fontFamily: 'inherit', fontSize: 16, fontWeight: 800, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.85 : 1 }}
    >
      {busy ? <span className="su-spin" style={{ width: 18, height: 18, borderRadius: '50%', border: '2.5px solid rgba(11,16,40,0.25)', borderTopColor: '#0B1028' }} /> : null}
      {children}
    </button>
  );
}

export const isEmail = (v: string) => /^\S+@\S+\.\S+$/.test(v.trim());
