'use client';

import { useEffect, useState } from 'react';
import { api, type AdminUser, type Channel, type Status } from './api';
import { Modal, Skeleton, ago, useToast, when } from './ui';
import { useMe } from './AdminShell';

type S = { platform: { defaultChannel: Channel; updatedAt: string }; admins: AdminUser[]; status: Status };

export default function AdminSettings() {
  const me = useMe();
  const [s, setS] = useState<S | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [na, setNa] = useState({ username: '', name: '', password: '' });
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const toast = useToast();

  useEffect(() => { api<S>('/settings').then(setS).catch((e: Error) => toast.err(e.message)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function post(body: Record<string, string>, ok: string) {
    setBusy(true);
    try { setS(await api<S>('/settings', { method: 'POST', body })); toast.ok(ok); return true; }
    catch (e) { toast.err((e as Error).message); return false; }
    finally { setBusy(false); }
  }

  if (!s) return <div className="ad-grid"><Skeleton h={60} /><Skeleton h={260} /><Skeleton h={220} /></div>;
  const st = s.status;

  return (
    <>
      <div className="ad-head"><div><h1>Settings</h1><p>Platform-wide WhatsApp channel, connection status and admin accounts.</p></div></div>
      <div className="ad-grid">
        <section className="ad-card">
          <h2>Default WhatsApp channel</h2>
          <p className="sub">Every tenant set to “Platform default” uses this. Switch to Meta when your Cloud API number is approved; a tenant can also override it on its WhatsApp tab.</p>
          <div className="ad-ch">
            {([['wishper', 'Wishper', 'QR-linked numbers · numbered text menus · pilot', st.wishper.ready], ['meta', 'Meta Cloud API', 'Official API · buttons and lists', st.meta.ready]] as const).map(([k, title, desc, ready]) => (
              <button key={k} className={`ad-chbtn ${s.platform.defaultChannel === k ? 'on' : ''}`} disabled={busy}
                onClick={() => { if (k !== s.platform.defaultChannel && confirm(`Switch the default channel to ${title}?`)) void post({ action: 'channel', channel: k }, `Default channel is now ${title}`); }}>
                <b>{title} {s.platform.defaultChannel === k && <span className="ad-badge active" style={{ marginLeft: 6 }}>Default</span>}</b>
                <small>{desc}</small>
                <small style={{ color: ready ? '#0B7A55' : '#9A6200', fontWeight: 700 }}>{ready ? '● Keys set on Vercel' : '● Keys missing on Vercel'}</small>
              </button>
            ))}
          </div>
          {s.platform.updatedAt && <p className="ad-small" style={{ marginTop: 10 }}>Last changed {when(s.platform.updatedAt, true)}.</p>}
        </section>

        <div className="ad-2even">
          <section className="ad-card">
            <h2>Wishper</h2><p className="sub">Set on Vercel → Environment Variables.</p>
            <div className="ad-kv">
              <div><span>API</span><code>{st.wishper.base}</code></div>
              <div><span>WISHPER_API_KEY</span>{st.wishper.ready ? '✅ set' : '❌ missing'}</div>
              <div><span>WISHPER_WEBHOOK_SECRET</span>{st.wishper.secret ? '✅ set' : '⚠️ not set'}</div>
              <div><span>Default session</span>{st.wishper.defaultSession ? <code>{st.wishper.defaultSession}</code> : '–'}</div>
              <div><span>Webhook URL</span><code>{st.webhooks.wishper}</code></div>
            </div>
          </section>
          <section className="ad-card">
            <h2>Meta Cloud API</h2><p className="sub">Set on Vercel → Environment Variables.</p>
            <div className="ad-kv">
              <div><span>META_ACCESS_TOKEN</span>{st.meta.ready ? '✅ set' : '❌ missing'}</div>
              <div><span>META_VERIFY_TOKEN</span>{st.meta.verifyToken ? '✅ set' : '⚠️ not set'}</div>
              <div><span>META_APP_SECRET</span>{st.meta.appSecret ? '✅ set' : '⚠️ not set'}</div>
              <div><span>Default number ID</span>{st.meta.defaultPhoneId ? <code>{st.meta.defaultPhoneId}</code> : '–'}</div>
              <div><span>Webhook URL</span><code>{st.webhooks.meta}</code></div>
            </div>
          </section>
        </div>

        <section className="ad-card">
          <h2>Admin accounts {me?.role === 'owner' && <button className="ad-btn sm" style={{ marginLeft: 'auto' }} onClick={() => { setNa({ username: '', name: '', password: '' }); setAdding(true); }}>＋ Add admin</button>}</h2>
          <p className="sub">People who can sign in here. The owner can add and remove admins and delete tenants.</p>
          <div className="ad-table-wrap"><table className="ad-table">
            <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Last sign-in</th><th>Added</th><th /></tr></thead>
            <tbody>{s.admins.map((a) => (
              <tr key={a.username}>
                <td><div className="ad-biz"><span className="ad-avatar" style={{ width: 30, height: 30, borderRadius: 9, fontSize: 13 }}>{(a.name || a.username)[0].toUpperCase()}</span><b>{a.name}{a.username === me?.username && ' (you)'}</b></div></td>
                <td>@{a.username}</td>
                <td><span className={`ad-badge cap ${a.role === 'owner' ? 'active' : 'plain'}`}>{a.role}</span></td>
                <td>{ago(a.lastLoginAt)}</td><td>{when(a.createdAt)}</td>
                <td style={{ textAlign: 'right' }}>{me?.role === 'owner' && a.username !== me.username && (
                  <button className="ad-btn danger sm" disabled={busy} onClick={() => { if (confirm(`Remove @${a.username}? They will be signed out.`)) void post({ action: 'removeAdmin', username: a.username }, 'Admin removed'); }}>Remove</button>
                )}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>

        <section className="ad-card" style={{ maxWidth: 560 }}>
          <h2>Change my password</h2><p className="sub">Signs you out everywhere else.</p>
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (pw.next !== pw.confirm) { toast.err('The new passwords do not match'); return; }
            if (await post({ action: 'password', current: pw.current, next: pw.next }, 'Password changed')) setPw({ current: '', next: '', confirm: '' });
          }}>
            <div className="ad-form">
              <label className="wide">Current password<input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required /></label>
              <label>New password<input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" required /></label>
              <label>Confirm new password<input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" required /></label>
            </div>
            <div className="ad-actions"><button className="ad-btn" disabled={busy}>Change password</button></div>
          </form>
        </section>
      </div>

      {adding && (
        <Modal title="Add an admin" sub="They sign in at /superadmin/login with this username and password. Share the password with them privately." onClose={() => setAdding(false)}>
          <form onSubmit={async (e) => { e.preventDefault(); if (await post({ action: 'addAdmin', ...na }, `@${na.username} added`)) setAdding(false); }}>
            <div className="ad-form">
              <label>Name<input value={na.name} onChange={(e) => setNa({ ...na, name: e.target.value })} required autoFocus /></label>
              <label>Username<input value={na.username} onChange={(e) => setNa({ ...na, username: e.target.value.toLowerCase().trim() })} required autoComplete="off" /></label>
              <label className="wide">Temporary password <em>8+ characters with a number</em><input type="password" value={na.password} onChange={(e) => setNa({ ...na, password: e.target.value })} required autoComplete="new-password" /></label>
            </div>
            <div className="ad-actions"><button type="button" className="ad-btn ghost" onClick={() => setAdding(false)}>Cancel</button><button className="ad-btn amber" disabled={busy}>Add admin</button></div>
          </form>
        </Modal>
      )}
      {toast.node}
    </>
  );
}
