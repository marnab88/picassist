'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import AuthShell from './AuthShell';
import { ErrorText, Field, PasswordField, PrimaryButton, isEmail } from './fields';
import { DEMO_MODE, postJson } from '@/lib/api';
import { demoSessionFor, findDemoAccount, saveSession } from '@/lib/session';
import GoogleButton, { type GoogleProfile } from './GoogleButton';
import Pia from '../Pia';

const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL || '/dashboard';

type LoginData = { token?: string; user?: { name?: string; email?: string; phone?: string } };

export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const router = useRouter();

  /** Stores who logged in and opens the dashboard. */
  const finish = (data: LoginData | undefined, mail: string, profile?: GoogleProfile) => {
    const known = findDemoAccount(mail);
    const base = known || demoSessionFor(mail, data?.user?.name || profile?.name, profile?.picture);
    saveSession({ ...base, name: data?.user?.name || base.name, phone: data?.user?.phone || base.phone, avatar: profile?.picture ?? base.avatar, token: data?.token }, remember);
    setName(base.name.split(' ')[0]);
    router.push(dashboardUrl);
  };

  const onGoogle = async (credential: string, profile: GoogleProfile) => {
    setError('');
    if (DEMO_MODE) return finish(undefined, profile.email, profile);
    setBusy(true);
    const res = await postJson<LoginData>('/auth/google', { credential });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    finish(res.data, profile.email, profile);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isEmail(email)) return setError('Please enter a valid email address.');
    if (!password) return setError('Please enter your password.');
    setBusy(true);
    setError('');
    const res = await postJson<LoginData>('/auth/login', { email: email.trim(), password });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    finish(res.data, email.trim());
  };

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Pia kept your chats"
      accent="moving."
      intro="Log in to see new leads, today's bookings and every conversation Pia handled while you were away."
      points={['Team inbox with one-tap takeover', "Today's bookings and reminders", 'Weekly report in rupees']}
      mood="wave"
      tip="Good to see you! Your customers never waited while you were gone."
      topRight={<>New to PicAssist? <a href="/signup" style={{ fontWeight: 700 }}>Start free trial</a></>}
    >
      {name ? (
        <div className="su-step" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 14 }}>
          <div className="su-float"><Pia mood="booked" size={150} /></div>
          <h2 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>Welcome back, {name}!</h2>
          <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.6, color: '#B8BDD9' }}>You're logged in. Opening your dashboard…</p>
          <a href={dashboardUrl} style={{ background: '#F5A524', color: '#0B1028', textDecoration: 'none', fontWeight: 800, padding: '15px 28px', borderRadius: 999 }}>Go to my dashboard</a>
        </div>
      ) : (
        <form className="su-step" onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>Log in to PicAssist</h2>
            <p style={{ margin: 0, fontSize: 15, color: '#B8BDD9' }}>Use Google or the email and password you signed up with.</p>
          </div>
          <GoogleButton onCredential={onGoogle} text="signin_with" />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12.5, color: '#6B7299' }}><span style={{ flex: 1, height: 1, background: '#2B3463' }} />or with email<span style={{ flex: 1, height: 1, background: '#2B3463' }} /></div>
          <Field label="Email" type="email" value={email} onChange={(v) => { setEmail(v); setError(''); }} placeholder="you@business.com" autoComplete="email" />
          <PasswordField
            label="Password"
            value={password}
            onChange={(v) => { setPassword(v); setError(''); }}
            placeholder="Your password"
            autoComplete="current-password"
            right={<a href="/forgot-password" style={{ fontSize: 13, fontWeight: 700 }}>Forgot password?</a>}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: '#B8BDD9', cursor: 'pointer' }}>
            <input type="checkbox" checked={remember} onChange={(e: ChangeEvent<HTMLInputElement>) => setRemember(e.target.checked)} style={{ accentColor: '#F5A524', width: 18, height: 18, margin: 0 }} />
            Keep me logged in on this device
          </label>
          <ErrorText message={error} />
          <PrimaryButton busy={busy}>{busy ? 'Logging in…' : 'Log in'}</PrimaryButton>
          <p style={{ margin: 0, textAlign: 'center', fontSize: 14, color: '#8C92B5' }}>
            Don't have an account? <a href="/signup" style={{ fontWeight: 700 }}>Start your 14-day free trial</a>
          </p>
          <p style={{ margin: 0, textAlign: 'center', fontSize: 14, color: '#8C92B5' }}>
            Shop owner or staff? <a href="/app/login" style={{ fontWeight: 700 }}>Sign in to the business app →</a>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
