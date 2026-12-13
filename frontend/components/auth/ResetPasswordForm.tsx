'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import AuthShell from './AuthShell';
import { ErrorText, PasswordField, PrimaryButton, StrengthMeter } from './fields';
import { postJson } from '@/lib/api';

export default function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const email = params.get('email') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8 || !/[0-9]/.test(password) || !/[a-zA-Z]/.test(password)) {
      return setError('Use at least 8 characters, with letters and numbers.');
    }
    if (password !== confirm) return setError('The two passwords don’t match.');
    setBusy(true);
    setError('');
    const res = await postJson('/auth/reset-password', { token, email, password, password_confirmation: confirm });
    setBusy(false);
    if (res.ok) setDone(true);
    else setError(res.error);
  };

  const missing = !token || !email;

  return (
    <AuthShell
      eyebrow="Account help"
      title="Choose a new"
      accent="password."
      intro="Pick something you haven't used before. After the change, every device is logged out for safety."
      points={['At least 8 characters', 'Mix letters and numbers', 'A symbol makes it stronger']}
      mood={done ? 'booked' : 'wave'}
      tip={done ? 'All set! Log in with your new password.' : 'Almost there. One new password and you’re back.'}
      topRight={<a href="/login" style={{ fontWeight: 700 }}>Log in</a>}
    >
      {done ? (
        <div className="su-step" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <span style={{ width: 64, height: 64, borderRadius: 20, background: '#34D399', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#0B1028" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
          </span>
          <h2 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>Password updated</h2>
          <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.6, color: '#B8BDD9' }}>Your new password is saved. Log in to get back to your inbox.</p>
          <a href="/login" style={{ textAlign: 'center', background: '#F5A524', color: '#0B1028', textDecoration: 'none', fontWeight: 800, padding: 16, borderRadius: 999 }}>Log in</a>
        </div>
      ) : missing ? (
        <div className="su-step" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>This link isn't complete</h2>
          <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.6, color: '#B8BDD9' }}>Open the reset link from your email again, or ask for a new one.</p>
          <a href="/forgot-password" style={{ textAlign: 'center', background: '#F5A524', color: '#0B1028', textDecoration: 'none', fontWeight: 800, padding: 16, borderRadius: 999 }}>Send a new link</a>
        </div>
      ) : (
        <form className="su-step" onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>Set a new password</h2>
            <p style={{ margin: 0, fontSize: 15, color: '#B8BDD9' }}>For <strong style={{ color: '#FFFFFF' }}>{email}</strong></p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <PasswordField label="New password" value={password} onChange={(v) => { setPassword(v); setError(''); }} placeholder="At least 8 characters" autoComplete="new-password" />
            <StrengthMeter password={password} />
          </div>
          <PasswordField label="Confirm new password" value={confirm} onChange={(v) => { setConfirm(v); setError(''); }} placeholder="Type it again" autoComplete="new-password" />
          <ErrorText message={error} />
          <PrimaryButton busy={busy}>{busy ? 'Saving…' : 'Save new password'}</PrimaryButton>
        </form>
      )}
    </AuthShell>
  );
}
