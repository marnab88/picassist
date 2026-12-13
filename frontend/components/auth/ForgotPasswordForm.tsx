'use client';

import { useState, type FormEvent } from 'react';
import AuthShell from './AuthShell';
import { ErrorText, Field, PrimaryButton, isEmail } from './fields';
import { postJson } from '@/lib/api';

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!isEmail(email)) return setError('Please enter the email you signed up with.');
    setBusy(true);
    setError('');
    const res = await postJson('/auth/forgot-password', { email: email.trim() });
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(res.error);
  };

  return (
    <AuthShell
      eyebrow="Account help"
      title="Forgot your password?"
      accent="No problem."
      intro="Enter the email you use for PicAssist and we'll send you a secure link to set a new password."
      points={['The link works for 60 minutes', 'Your chats and bookings stay safe', 'Pia keeps replying to customers meanwhile']}
      mood={sent ? 'booked' : 'thinking'}
      tip={sent ? 'Link sent! Check your inbox and spam folder.' : 'It happens to everyone. Let’s get you back in.'}
      topRight={<>Remembered it? <a href="/login" style={{ fontWeight: 700 }}>Log in</a></>}
    >
      {sent ? (
        <div className="su-step" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <span style={{ position: 'relative', width: 72, height: 72, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span className="su-ring" style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '2px solid #34D399' }} />
            <span style={{ width: 64, height: 64, borderRadius: 20, background: '#34D399', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#0B1028" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>
            </span>
          </span>
          <h2 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>Check your email</h2>
          <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.6, color: '#B8BDD9' }}>
            If an account exists for <strong style={{ color: '#FFFFFF' }}>{email.trim()}</strong>, we've sent a link to reset your password. It may take a minute to arrive.
          </p>
          <a href="/login" style={{ textAlign: 'center', background: '#F5A524', color: '#0B1028', textDecoration: 'none', fontWeight: 800, padding: 16, borderRadius: 999 }}>Back to log in</a>
          <p style={{ margin: 0, textAlign: 'center', fontSize: 14, color: '#8C92B5' }}>
            Didn't get it?{' '}
            <button type="button" onClick={() => { setSent(false); }} style={{ background: 'none', border: 'none', padding: 0, color: '#F5A524', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
              Try another email
            </button>{' '}
            or write to <a href="mailto:info@picassist.in" style={{ fontWeight: 700 }}>info@picassist.in</a>
          </p>
        </div>
      ) : (
        <form className="su-step" onSubmit={send} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>Reset your password</h2>
            <p style={{ margin: 0, fontSize: 15, color: '#B8BDD9' }}>We'll email you a link to choose a new one.</p>
          </div>
          <Field label="Email" type="email" value={email} onChange={(v) => { setEmail(v); setError(''); }} placeholder="you@business.com" autoComplete="email" />
          <ErrorText message={error} />
          <PrimaryButton busy={busy}>{busy ? 'Sending link…' : 'Send reset link'}</PrimaryButton>
          <a href="/login" style={{ textAlign: 'center', fontSize: 14, fontWeight: 700 }}>&larr; Back to log in</a>
        </form>
      )}
    </AuthShell>
  );
}
