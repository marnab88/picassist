'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api, type AdminUser } from './api';

type Me = { admin: AdminUser | null; needsSetup: boolean; error?: string };

function nextUrl() {
  try {
    const n = new URLSearchParams(location.search).get('next') || '';
    return n.startsWith('/superadmin') && !n.startsWith('//') ? n : '/superadmin';
  } catch { return '/superadmin'; }
}

export default function AdminLogin() {
  const [me, setMe] = useState<Me | null>(null);
  const [f, setF] = useState({ username: '', password: '', name: '', setupKey: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api<Me>('/auth').then((m) => { if (m.admin) location.replace(nextUrl()); else setMe(m); })
      .catch((e: Error) => setMe({ admin: null, needsSetup: false, error: e.message }));
  }, []);

  const setup = Boolean(me?.needsSetup);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    if (setup && f.password !== f.confirm) { setErr('The two passwords do not match'); return; }
    setBusy(true);
    try {
      await api('/auth', { method: 'POST', body: setup
        ? { action: 'setup', setupKey: f.setupKey, username: f.username, name: f.name, password: f.password }
        : { action: 'login', username: f.username, password: f.password } });
      location.replace(nextUrl());
    } catch (e2) {
      setErr((e2 as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="ad-login">
      <div className="ad-login-art">
        <div className="ad-brand"><i>✦</i>PicAssist</div>
        <div>
          <h2>Run every WhatsApp shop from one place.</h2>
          <p>Tenants, numbers, channels, orders and message logs for the whole PicAssist platform.</p>
          <div className="ad-login-points">
            <div><b>🏪</b>Add businesses and connect their WhatsApp numbers</div>
            <div><b>🔀</b>Switch between Wishper and Meta Cloud API any time</div>
            <div><b>📈</b>Watch orders and messages as they happen</div>
          </div>
        </div>
        <small style={{ color: '#8D95BD' }}>© {new Date().getFullYear()} PicSoftware</small>
      </div>

      <div className="ad-login-form">
        <form className="ad-login-card" onSubmit={submit}>
          {!me ? (
            <div className="ad-skel" style={{ height: 280 }} />
          ) : (
            <>
              <h1>{setup ? 'Create the super admin' : 'Super admin sign in'}</h1>
              <p>{setup ? 'First-time setup. You need the SUPERADMIN_KEY from Vercel.' : 'Sign in with your admin username and password.'}</p>
              {me.error && <div className="ad-msg err">{me.error}</div>}
              {err && <div className="ad-msg err" role="alert">{err}</div>}

              {setup && (
                <>
                  <label className="ad-field"><span>Setup key</span>
                    <input type="password" value={f.setupKey} onChange={(e) => setF({ ...f, setupKey: e.target.value })} autoComplete="off" required />
                  </label>
                  <label className="ad-field"><span>Your name</span>
                    <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Arnab" />
                  </label>
                </>
              )}
              <label className="ad-field"><span>Username</span>
                <input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} autoComplete="username" autoFocus={!setup} required />
              </label>
              <label className="ad-field"><span>Password</span>
                <div className="ad-pw">
                  <input type={show ? 'text' : 'password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete={setup ? 'new-password' : 'current-password'} required />
                  <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
                </div>
              </label>
              {setup && (
                <label className="ad-field"><span>Confirm password</span>
                  <input type={show ? 'text' : 'password'} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="new-password" required />
                  <span className="ad-small">At least 8 characters, with letters and a number.</span>
                </label>
              )}
              <button className="ad-btn amber" disabled={busy}>{busy ? 'Please wait…' : setup ? 'Create account and sign in' : 'Sign in'}</button>
              <p className="ad-small" style={{ marginTop: 14, textAlign: 'center' }}>Signed in for 12 hours. 10 wrong tries locks sign-in for 15 minutes.</p>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
