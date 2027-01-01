'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { bapi, type Me } from './bapi';

function nextUrl() {
  try { const n = new URLSearchParams(location.search).get('next') || ''; return n.startsWith('/app') && !n.startsWith('//') ? n : '/app'; } catch { return '/app'; }
}

export default function BizLogin() {
  const [ready, setReady] = useState(false);
  const [f, setF] = useState({ username: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { bapi<Me>('/auth').then((m) => { if (m.user) location.replace(nextUrl()); else setReady(true); }).catch(() => setReady(true)); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await bapi('/auth', { method: 'POST', body: { username: f.username, password: f.password } }); location.replace(nextUrl()); }
    catch (e2) { setErr((e2 as Error).message); setBusy(false); }
  }

  return (
    <div className="ux-login">
      <div className="ux-login-art">
        <div className="ux-brand"><i>✦</i>PicAssist</div>
        <div>
          <h2>Every enquiry answered. Every booking kept.</h2>
          <p>Your WhatsApp inbox, leads, calendar and reminders in one place, with the bot working 24×7.</p>
          <div className="ux-login-points">
            <div><b>💬</b>Reply to customers or let the bot handle them</div>
            <div><b>📅</b>Real-time bookings with no double booking</div>
            <div><b>⏰</b>Automatic reminders and follow-ups</div>
          </div>
        </div>
        <small style={{ color: '#8D95BD' }}>© {new Date().getFullYear()} PicSoftware</small>
      </div>
      <div className="ux-login-form">
        <form className="ux-login-card" onSubmit={submit}>
          {!ready ? <div className="ux-skel" style={{ height: 240 }} /> : (
            <>
              <h1>Sign in to your business</h1>
              <p>Use the username and password your admin gave you.</p>
              {err && <div className="ux-msg err" role="alert">{err}</div>}
              <label className="ux-field"><span>Username</span>
                <input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} autoComplete="username" autoFocus required />
              </label>
              <label className="ux-field"><span>Password</span>
                <div className="ux-pw">
                  <input type={show ? 'text' : 'password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" required />
                  <button type="button" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
                </div>
              </label>
              <button className="ux-btn amber" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
              <p className="ux-small" style={{ marginTop: 14, textAlign: 'center' }}>Forgot your password? Ask your business admin to reset it.</p>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
