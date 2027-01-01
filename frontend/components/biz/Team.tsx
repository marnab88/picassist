'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { bapi } from './bapi';
import { useBiz } from './BizShell';
import { Modal, Skeleton, ago, useToast } from '../admin/ui';

type U = { username: string; name: string; role: 'admin' | 'receptionist' | 'staff'; staffId: string | null; phone: string; active: boolean; createdAt: string; lastLoginAt: string | null };
type S = { users: U[]; staff: { id: string; name: string }[] };
const ROLE: Record<U['role'], [string, string]> = {
  admin: ['Admin', 'Everything, including setup, automation and team'],
  receptionist: ['Receptionist', 'Inbox, leads and calendar; no settings'],
  staff: ['Staff', 'Their own schedule; mark check-in, attended, no-show'],
};

export default function Team() {
  const { user } = useBiz();
  const [s, setS] = useState<S | null>(null);
  const [adding, setAdding] = useState(false);
  const [reset, setReset] = useState<U | null>(null);
  const [pw, setPw] = useState({ current: '', next: '' });
  const toast = useToast();
  useEffect(() => { bapi<S>('/team').then(setS).catch((e: Error) => toast.err(e.message)); }, [toast.err]);
  async function post(body: Record<string, unknown>, ok: string) {
    try { setS(await bapi<S>('/team', { method: 'POST', body })); toast.ok(ok); return true; } catch (e) { toast.err((e as Error).message); return false; }
  }
  if (!s) return <Skeleton h={300} />;
  return (
    <>
      <div className="ad-head"><div><h1>Team</h1><p>Who can sign in to your PicAssist app, and what they can do.</p></div>
        <div className="ad-head-r"><button className="ad-btn amber" onClick={() => setAdding(true)}>＋ Add person</button></div></div>
      <section className="ad-card" style={{ marginBottom: 16 }}>
        <div className="ad-table-wrap"><table className="ad-table">
          <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Calendar</th><th>Last sign-in</th><th /></tr></thead>
          <tbody>{s.users.map((u) => (
            <tr key={u.username} style={{ opacity: u.active ? 1 : 0.55 }}>
              <td><b>{u.name}{u.username === user.username ? ' (you)' : ''}</b>{!u.active && <small>Deactivated</small>}</td>
              <td>@{u.username}</td>
              <td>
                <select value={u.role} disabled={u.username === user.username} onChange={(e) => void post({ action: 'update', username: u.username, role: e.target.value }, 'Role updated')}>
                  {Object.entries(ROLE).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </td>
              <td>{u.role === 'staff' ? (
                <select value={u.staffId || ''} onChange={(e) => void post({ action: 'update', username: u.username, staffId: e.target.value || null }, 'Linked')}>
                  <option value="">Not linked</option>{s.staff.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                </select>) : <span className="ad-small">All</span>}</td>
              <td>{ago(u.lastLoginAt)}</td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{u.username !== user.username && <>
                <button className="ad-btn ghost sm" onClick={() => setReset(u)}>Reset password</button>{' '}
                <button className="ad-btn ghost sm" onClick={() => void post({ action: 'update', username: u.username, active: !u.active }, u.active ? 'Deactivated' : 'Activated')}>{u.active ? 'Deactivate' : 'Activate'}</button>{' '}
                <button className="ad-btn danger sm" onClick={() => { if (confirm(`Delete @${u.username}?`)) void post({ action: 'delete', username: u.username }, 'Deleted'); }}>Delete</button>
              </>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <div className="ad-list" style={{ marginTop: 16 }}>{Object.entries(ROLE).map(([k, [l, d]]) => <div className="r" key={k}><span className="grow"><b>{l}</b><small>{d}</small></span></div>)}</div>
      </section>
      {!user.impersonatedBy && <section className="ad-card" style={{ maxWidth: 520 }}>
        <h2>Change my password</h2>
        <form onSubmit={async (e) => {
          e.preventDefault();
          try { await bapi('/auth', { method: 'POST', body: { action: 'password', ...pw } }); setPw({ current: '', next: '' }); toast.ok('Password changed'); } catch (e2) { toast.err((e2 as Error).message); }
        }}>
          <div className="ad-form">
            <label>Current password<input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required /></label>
            <label>New password<input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" required /></label>
          </div>
          <div className="ad-actions"><button className="ad-btn">Change password</button></div>
        </form>
      </section>}
      {adding && <AddUser staff={s.staff} onClose={() => setAdding(false)} onSave={async (b) => { if (await post({ action: 'create', ...b }, `@${b.username} added`)) setAdding(false); }} />}
      {reset && <Modal title={`New password for @${reset.username}`} sub="Share it with them privately. They are signed out everywhere." onClose={() => setReset(null)}>
        <form onSubmit={async (e) => { e.preventDefault(); const v = (e.currentTarget.elements.namedItem('pw') as HTMLInputElement).value; if (await post({ action: 'update', username: reset.username, password: v }, 'Password reset')) setReset(null); }}>
          <input name="pw" type="password" autoComplete="new-password" required placeholder="8+ characters with a number" autoFocus />
          <div className="ad-actions"><button type="button" className="ad-btn ghost" onClick={() => setReset(null)}>Cancel</button><button className="ad-btn amber">Set password</button></div>
        </form>
      </Modal>}
      {toast.node}
    </>
  );
}

function AddUser({ staff, onClose, onSave }: { staff: { id: string; name: string }[]; onClose: () => void; onSave: (b: Record<string, string>) => void }) {
  const [f, setF] = useState({ name: '', username: '', password: '', role: 'receptionist', staffId: '' });
  return (
    <Modal title="Add a person" sub="They sign in at /app/login with this username and password." onClose={onClose}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); onSave(f); }}>
        <div className="ad-form">
          <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus /></label>
          <label>Username<input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().replace(/\s/g, '') })} required autoComplete="off" /></label>
          <label>Role<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{Object.entries(ROLE).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {f.role === 'staff' && <label>Their calendar<select value={f.staffId} onChange={(e) => setF({ ...f, staffId: e.target.value })}><option value="">Not linked</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
          <label className="wide">Temporary password <em>8+ characters with a number</em><input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required autoComplete="new-password" /></label>
        </div>
        <div className="ad-actions"><button type="button" className="ad-btn ghost" onClick={onClose}>Cancel</button><button className="ad-btn amber">Add</button></div>
      </form>
    </Modal>
  );
}
