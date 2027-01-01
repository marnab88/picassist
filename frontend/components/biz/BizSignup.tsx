'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { bapi, type Me } from './bapi';

const TYPES: [string, string, string][] = [
  ['clinic', '🩺', 'Clinic'], ['coaching', '🎓', 'Coaching'], ['realestate', '🏠', 'Real estate'],
  ['salon', '💇', 'Salon / spa'], ['gym', '🏋️', 'Gym'], ['laundry', '🧺', 'Laundry'],
  ['grocery', '🛒', 'Grocery'], ['vegetables', '🥦', 'Vegetables'], ['other', '🏪', 'Other'],
];

type Form = { businessName: string; type: string; ownerName: string; phone: string; email: string; city: string; username: string; password: string; agree: boolean; website: string };
const suggest = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').slice(0, 20);

export default function BizSignup() {
  const [ready, setReady] = useState(false);
  const [f, setF] = useState<Form>({ businessName: '', type: '', ownerName: '', phone: '', email: '', city: '', username: '', password: '', agree: false, website: '' });
  const [touchedUser, setTouchedUser] = useState(false);
  const [avail, setAvail] = useState<null | boolean>(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; field?: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { bapi<Me>('/auth').then((m) => { if (m.user) location.replace('/app'); else setReady(true); }).catch(() => setReady(true)); }, []);

  // Suggest a username from the business name until the person types their own.
  useEffect(() => { if (!touchedUser) setF((x) => ({ ...x, username: suggest(x.businessName) })); }, [f.businessName, touchedUser]);

  useEffect(() => {
    setAvail(null);
    if (timer.current) clearTimeout(timer.current);
    if (!/^[a-z0-9._-]{3,32}$/.test(f.username)) return;
    timer.current = setTimeout(() => {
      fetch(`/api/app/signup?username=${encodeURIComponent(f.username)}`).then((r) => r.json()).then((r: { available: boolean }) => setAvail(r.available)).catch(() => {});
    }, 400);
  }, [f.username]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setF({ ...f, [k]: v }); if (err?.field === k) setErr(null); };

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null);
    if (!f.type) { setErr({ text: 'Please pick your type of business', field: 'type' }); return; }
    setBusy(true);
    try {
      const r = await fetch('/api/app/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
      const j = await r.json().catch(() => ({})) as { error?: string; field?: string };
      if (!r.ok) { setErr({ text: j.error || 'Something went wrong. Please try again.', field: j.field }); setBusy(false); return; }
      location.replace('/app?welcome=1');
    } catch { setErr({ text: 'Network problem. Please check your connection and try again.' }); setBusy(false); }
  }

  const bad = (k: string) => (err?.field === k ? ' bl-bad' : '');

  return (
    <div className="ux-login">
      <div className="ux-login-art">
        <a href="/app" className="ux-brand" style={{ color: '#fff', textDecoration: 'none' }}><i>✦</i>PicAssist</a>
        <div>
          <h2>Start your 14-day free trial</h2>
          <p>Set up bookings, reminders and lead follow-ups on WhatsApp for your business. No card needed.</p>
          <div className="ux-login-points">
            <div><b>📅</b>Customers book on WhatsApp, 24×7</div>
            <div><b>⏰</b>Reminders and follow-ups go out on their own</div>
            <div><b>🎯</b>Every enquiry saved as a lead</div>
            <div><b>💬</b>Your team can take over any chat</div>
          </div>
        </div>
        <a href="/app" style={{ color: '#B8BFDD', fontSize: 13 }}>← See all features and the video</a>
      </div>
      <div className="ux-login-form">
        <form className="ux-login-card bl-signup" onSubmit={submit} noValidate>
          {!ready ? <div className="ux-skel" style={{ height: 420 }} /> : (
            <>
              <h1>Create your business account</h1>
              <p>Already have one? <a href="/app/login">Log in</a></p>
              {err && <div className="ux-msg err" role="alert">{err.text}</div>}

              <label className={`ux-field${bad('businessName')}`}><span>Business name</span>
                <input value={f.businessName} onChange={(e) => set('businessName', e.target.value)} placeholder="e.g. Care Plus Clinic" maxLength={80} required autoFocus />
              </label>

              <div className={`ux-field${bad('type')}`}><span>Type of business</span>
                <div className="bl-typepick" role="radiogroup" aria-label="Type of business">
                  {TYPES.map(([k, i, l]) => (
                    <button type="button" key={k} role="radio" aria-checked={f.type === k} className={f.type === k ? 'on' : ''} onClick={() => set('type', k)}><i>{i}</i>{l}</button>
                  ))}
                </div>
              </div>

              <div className="bl-two">
                <label className={`ux-field${bad('ownerName')}`}><span>Your name</span>
                  <input value={f.ownerName} onChange={(e) => set('ownerName', e.target.value)} autoComplete="name" maxLength={60} required />
                </label>
                <label className={`ux-field${bad('phone')}`}><span>Your WhatsApp number</span>
                  <input value={f.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" autoComplete="tel" placeholder="98765 43210" maxLength={20} required />
                </label>
              </div>
              <div className="bl-two">
                <label className={`ux-field${bad('email')}`}><span>Email <em>(optional)</em></span>
                  <input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" maxLength={120} />
                </label>
                <label className="ux-field"><span>City</span>
                  <input value={f.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2" maxLength={60} />
                </label>
              </div>

              <div className="bl-two">
                <label className={`ux-field${bad('username')}`}><span>Choose a username</span>
                  <input value={f.username} onChange={(e) => { setTouchedUser(true); set('username', e.target.value.toLowerCase().replace(/\s/g, '')); }} autoComplete="username" maxLength={32} required />
                  <small className={`bl-hint ${avail === false ? 'no' : avail ? 'ok' : ''}`}>
                    {f.username && !/^[a-z0-9._-]{3,32}$/.test(f.username) ? '3–32 letters, numbers, dot, dash or underscore' : avail === false ? 'Taken, try another' : avail ? '✓ Available' : 'You’ll log in with this'}
                  </small>
                </label>
                <label className={`ux-field${bad('password')}`}><span>Password</span>
                  <div className="ux-pw">
                    <input type={show ? 'text' : 'password'} value={f.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" minLength={8} required />
                    <button type="button" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
                  </div>
                  <small className="bl-hint">At least 8 characters, with a letter and a number</small>
                </label>
              </div>

              <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} aria-hidden="true" style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />

              <label className={`bl-agree${bad('agree')}`}>
                <input type="checkbox" checked={f.agree} onChange={(e) => set('agree', e.target.checked)} />
                <span>I agree that PicAssist may contact me on WhatsApp and email about this account, including to connect my WhatsApp number.</span>
              </label>

              <button className="ux-btn amber" disabled={busy} style={{ width: '100%' }}>{busy ? 'Creating your account…' : 'Create account and start free trial'}</button>
              <p className="ux-small" style={{ marginTop: 12, textAlign: 'center' }}>You become the admin of this business and can add your team later.</p>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
