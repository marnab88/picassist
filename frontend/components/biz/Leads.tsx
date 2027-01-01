'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { bapi, phoneFmt, stageOf, LOST_REASONS, SOURCE_LABEL, SOURCES, STAGES, type Lead, type Stage } from './bapi';
import { useBiz } from './BizShell';
import BookingModal from './BookingModal';
import { Modal, ago, rupees, useToast } from '../admin/ui';

type U = { username: string; name: string };
const dtLocal = (iso: string) => { const d = new Date(Date.parse(iso) + 330 * 60000); return d.toISOString().slice(0, 16); };
const fromLocal = (v: string) => new Date(Date.parse(`${v}:00Z`) - 330 * 60000).toISOString();

export default function Leads() {
  const { tenant } = useBiz();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [users, setUsers] = useState<U[]>([]);
  const [view, setView] = useState<'board' | 'list'>('board');
  const [q, setQ] = useState('');
  const [src, setSrc] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [lostFor, setLostFor] = useState<Lead | null>(null);
  const toast = useToast();

  const load = () => bapi<{ leads: Lead[]; users: U[] }>('/leads').then((r) => { setLeads(r.leads); setUsers(r.users); }).catch((e: Error) => toast.err(e.message));
  useEffect(() => {
    void load();
    try { const l = new URLSearchParams(location.search).get('l'); if (l) setOpen(l); } catch { /* ignore */ }
    const h = setInterval(load, 30000); return () => clearInterval(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(() => (leads || []).filter((l) => {
    const s = q.trim().toLowerCase();
    if (src && l.source !== src) return false;
    return !s || [l.name, l.contactName, l.phone, l.interest, l.id].some((x) => (x || '').toLowerCase().includes(s));
  }), [leads, q, src]);

  async function patch(id: string, body: Record<string, unknown>, ok?: string) {
    try {
      const r = await bapi<{ lead: Lead }>(`/leads/${id}`, { method: 'PATCH', body });
      setLeads((ls) => (ls || []).map((l) => (l.id === id ? { ...l, ...r.lead, events: r.lead.events.slice(-30) } : l)));
      if (ok) toast.ok(ok);
      return true;
    } catch (e) { toast.err((e as Error).message); return false; }
  }
  function drop(stage: Stage) {
    const l = leads?.find((x) => x.id === drag);
    setDrag(null); setOver(null);
    if (!l || l.stage === stage) return;
    if (stage === 'lost') { setLostFor(l); return; }
    void patch(l.id, { stage }, `${l.name || phoneFmt(l.phone)} → ${stageOf(stage).label}`);
  }

  const lead = leads?.find((l) => l.id === open) || null;
  const total = shown.reduce((s, l) => s + (l.stage === 'booked' || l.stage === 'attended' ? l.value : 0), 0);

  return (
    <>
      <div className="ad-head">
        <div><h1>Leads</h1><p>Every enquiry from WhatsApp, ads, walk-ins and calls, from first message to visit.</p></div>
        <div className="ad-head-r">
          <div className="ad-seg"><button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>Board</button><button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>List</button></div>
          <button className="ad-btn amber" onClick={() => setAdding(true)}>＋ Add lead</button>
        </div>
      </div>
      <div className="ad-toolbar">
        <input placeholder="Search name, phone, interest…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search leads" />
        <select value={src} onChange={(e) => setSrc(e.target.value)} style={{ maxWidth: 180 }} aria-label="Source">
          <option value="">All sources</option>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
        </select>
        <span className="ad-small">{shown.length} leads{total ? ` · ${rupees(total)} booked value` : ''}</span>
      </div>

      {!leads ? <div className="ad-skel" style={{ height: 420 }} /> : view === 'board' ? (
        <div className="bz-board">
          {STAGES.map((s) => {
            const col = shown.filter((l) => l.stage === s.key);
            return (
              <div key={s.key} className={`bz-col ${over === s.key ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(s.key); }} onDragLeave={() => setOver(null)} onDrop={() => drop(s.key)}>
                <div className="bz-col-head"><i style={{ background: s.color }} />{s.label}<span>{col.length}</span></div>
                {col.slice(0, 60).map((l) => {
                  const overdue = l.nextAction && Date.parse(l.nextAction.at) < Date.now();
                  return (
                    <div key={l.id} className={`bz-card ${overdue ? 'overdue' : ''}`} draggable onDragStart={() => setDrag(l.id)} onClick={() => setOpen(l.id)}>
                      <b>{l.name || l.contactName || phoneFmt(l.phone)}</b>
                      {l.interest && <span style={{ color: '#454B6E' }}>{l.interest}</span>}
                      <div className="row"><span>{SOURCE_LABEL[l.source] || l.source}{l.convOwner === 'human' ? ' · 👤' : ''}</span><span>{ago(l.updatedAt)}</span></div>
                      {l.nextAction && <div className="row" style={{ color: overdue ? '#B42328' : '#6B7194' }}><span>⏰ {l.nextAction.text}</span><span>{new Date(l.nextAction.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></div>}
                    </div>
                  );
                })}
                {col.length === 0 && <p className="ad-small" style={{ textAlign: 'center', padding: '14px 0' }}>Drop here</p>}
              </div>
            );
          })}
        </div>
      ) : (
        <section className="ad-card" style={{ paddingBottom: 20 }}>
          {shown.length === 0 ? <div className="ad-empty"><b>No leads</b>They appear as soon as people message your WhatsApp number.</div> : (
            <div className="ad-table-wrap"><table className="ad-table">
              <thead><tr><th>Lead</th><th>Stage</th><th>Source</th><th>Interest</th><th>Owner</th><th>Next follow-up</th><th>Updated</th></tr></thead>
              <tbody>{shown.map((l) => (
                <tr key={l.id} className="click" onClick={() => setOpen(l.id)}>
                  <td><b>{l.name || l.contactName || phoneFmt(l.phone)}</b><small>{phoneFmt(l.phone)} · {l.id}</small></td>
                  <td><span className="bz-chip" style={{ background: `${stageOf(l.stage).color}1a`, color: stageOf(l.stage).color }}>{stageOf(l.stage).label}</span></td>
                  <td>{SOURCE_LABEL[l.source] || l.source}</td><td>{l.interest || '–'}</td>
                  <td>{users.find((u) => u.username === l.owner)?.name || '–'}</td>
                  <td style={{ color: l.nextAction && Date.parse(l.nextAction.at) < Date.now() ? '#B42328' : undefined }}>{l.nextAction ? `${l.nextAction.text} · ${new Date(l.nextAction.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : '–'}</td>
                  <td>{ago(l.updatedAt)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </section>
      )}

      {lead && <LeadDrawer lead={lead} users={users} appointment={tenant.appointment} onClose={() => { setOpen(null); history.replaceState(null, '', location.pathname); }} onPatch={patch} onLost={() => setLostFor(lead)} onBooked={(msg) => { toast.ok(msg); void load(); }} />}
      {lostFor && <LostModal lead={lostFor} onClose={() => setLostFor(null)} onSave={async (reason) => { if (await patch(lostFor.id, { stage: 'lost', lostReason: reason }, 'Marked as lost')) setLostFor(null); }} />}
      {adding && <AddLead onClose={() => setAdding(false)} onDone={(l) => { setAdding(false); toast.ok(`Lead ${l.id} added`); void load().then(() => setOpen(l.id)); }} />}
      {toast.node}
    </>
  );
}

function LostModal({ lead, onClose, onSave }: { lead: Lead; onClose: () => void; onSave: (r: string) => void }) {
  const [r, setR] = useState(LOST_REASONS[0]);
  const [other, setOther] = useState('');
  return (
    <Modal title={`Mark ${lead.name || phoneFmt(lead.phone)} as lost?`} sub="Follow-ups stop for this lead. You can reopen it any time." onClose={onClose}>
      <div className="ad-form">
        <label className="wide">Reason<select value={r} onChange={(e) => setR(e.target.value)}>{LOST_REASONS.map((x) => <option key={x}>{x}</option>)}</select></label>
        {r === 'Other' && <label className="wide">Details<input value={other} onChange={(e) => setOther(e.target.value)} autoFocus /></label>}
      </div>
      <div className="ad-actions"><button className="ad-btn ghost" onClick={onClose}>Cancel</button><button className="ad-btn danger" onClick={() => onSave(r === 'Other' ? other || 'Other' : r)}>Mark as lost</button></div>
    </Modal>
  );
}

function LeadDrawer({ lead, users, appointment, onClose, onPatch, onLost, onBooked }: {
  lead: Lead; users: U[]; appointment: boolean; onClose: () => void; onPatch: (id: string, b: Record<string, unknown>, ok?: string) => Promise<boolean>; onLost: () => void; onBooked: (m: string) => void;
}) {
  const [f, setF] = useState({ name: lead.name, interest: lead.interest, value: String(lead.value || ''), nextAt: lead.nextAction ? dtLocal(lead.nextAction.at) : '', nextText: lead.nextAction?.text || '' });
  const [note, setNote] = useState('');
  const [booking, setBooking] = useState(false);
  useEffect(() => { setF({ name: lead.name, interest: lead.interest, value: String(lead.value || ''), nextAt: lead.nextAction ? dtLocal(lead.nextAction.at) : '', nextText: lead.nextAction?.text || '' }); }, [lead.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  const st = stageOf(lead.stage);
  return (
    <>
      <div className="bz-drawer-bg" onClick={onClose} />
      <aside className="bz-drawer" role="dialog" aria-label={`Lead ${lead.id}`}>
        <div className="bz-drawer-head">
          <div className="grow">
            <h2>{lead.name || lead.contactName || phoneFmt(lead.phone)}</h2>
            <p>{phoneFmt(lead.phone)} · {lead.id} · {SOURCE_LABEL[lead.source] || lead.source} · since {new Date(lead.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>
            <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <span className="bz-chip" style={{ background: `${st.color}1a`, color: st.color }}>{st.label}</span>
              {lead.optedOut && <span className="bz-chip" style={{ background: '#FDECEC', color: '#B42328' }}>Opted out</span>}
              {lead.lostReason && lead.stage === 'lost' && <span className="bz-chip" style={{ background: '#F1F5F9', color: '#475569' }}>{lead.lostReason}</span>}
            </div>
          </div>
          <button className="bz-x" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="bz-drawer-body">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a className="ad-btn sm" href={`/app/inbox?c=${lead.phone}`}>💬 Open chat</a>
            {appointment && <button className="ad-btn amber sm" onClick={() => setBooking(true)}>📅 Book</button>}
            {lead.stage !== 'lost' ? <button className="ad-btn ghost sm" onClick={onLost}>Mark lost</button> : <button className="ad-btn ghost sm" onClick={() => void onPatch(lead.id, { stage: 'engaged' }, 'Reopened')}>Reopen</button>}
          </div>
          <div className="ad-form">
            <label>Stage
              <select value={lead.stage} onChange={(e) => { if (e.target.value === 'lost') onLost(); else void onPatch(lead.id, { stage: e.target.value }, 'Stage updated'); }}>
                {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
            <label>Owner
              <select value={lead.owner || ''} onChange={(e) => void onPatch(lead.id, { owner: e.target.value || null }, 'Owner updated')}>
                <option value="">Unassigned</option>{users.map((u) => <option key={u.username} value={u.username}>{u.name}</option>)}
              </select>
            </label>
            <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} onBlur={() => f.name !== lead.name && void onPatch(lead.id, { name: f.name }, 'Saved')} /></label>
            <label>Value (₹)<input type="number" min={0} value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} onBlur={() => Number(f.value || 0) !== lead.value && void onPatch(lead.id, { value: Number(f.value || 0) }, 'Saved')} /></label>
            <label className="wide">Interested in<input value={f.interest} onChange={(e) => setF({ ...f, interest: e.target.value })} onBlur={() => f.interest !== lead.interest && void onPatch(lead.id, { interest: f.interest }, 'Saved')} /></label>
          </div>
          {Object.keys(lead.answers).length > 0 && <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Answers from the chat</div>
            <div className="bz-kv">{Object.entries(lead.answers).map(([k, v]) => <div key={k}><span>{k[0].toUpperCase() + k.slice(1)}</span><b>{v}</b></div>)}</div>
          </div>}
          <div className="ad-card" style={{ padding: 14, background: 'var(--soft)' }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>⏰ Next follow-up</div>
            <div className="ad-form">
              <label>When<input type="datetime-local" value={f.nextAt} onChange={(e) => setF({ ...f, nextAt: e.target.value })} /></label>
              <label>What<input value={f.nextText} onChange={(e) => setF({ ...f, nextText: e.target.value })} placeholder="Call back about fees" /></label>
            </div>
            <div className="ad-actions" style={{ marginTop: 10 }}>
              {lead.nextAction && <button className="ad-btn ghost sm" onClick={() => { setF({ ...f, nextAt: '', nextText: '' }); void onPatch(lead.id, { nextAction: null }, 'Follow-up cleared'); }}>Clear</button>}
              <button className="ad-btn sm" disabled={!f.nextAt} onClick={() => void onPatch(lead.id, { nextAction: { at: fromLocal(f.nextAt), text: f.nextText || 'Follow up' } }, 'Follow-up saved')}>Save follow-up</button>
            </div>
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Add a note</div>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only your team sees this" style={{ minHeight: 60 }} />
            <div className="ad-actions" style={{ marginTop: 6 }}><button className="ad-btn ghost sm" disabled={!note.trim()} onClick={async () => { if (await onPatch(lead.id, { note }, 'Note added')) setNote(''); }}>Add note</button></div>
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>History</div>
            <div className="bz-timeline">{[...lead.events].reverse().map((e, i) => (
              <div key={i}>
                <b>{e.type === 'stage' ? `${stageOf(e.from || '').label} → ${stageOf(e.to || '').label}` : e.type === 'created' ? 'Lead created' : e.type === 'note' ? 'Note' : e.type === 'answer' ? 'Answered' : e.type === 'handoff' ? 'Handed to a person' : e.type === 'resumed' ? 'Bot resumed' : e.type === 'opt_out' ? 'Opted out' : e.type === 'opt_in' ? 'Consent recorded' : e.type === 'owner' ? 'Owner changed' : e.type === 'follow_up' ? 'Follow-up set' : e.type === 'order' ? 'Order' : e.type.replace(/_/g, ' ')}</b>
                {e.note && <span> · {e.note}</span>}
                <small>{e.by === 'bot' ? 'Bot' : e.by} · {new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small>
              </div>
            ))}</div>
          </div>
        </div>
      </aside>
      {booking && <BookingModal prefill={{ phone: lead.phone, name: lead.name || lead.contactName || '', source: lead.source, consent: !lead.optedOut }} onClose={() => setBooking(false)} onDone={(_a, msg) => { setBooking(false); onBooked(msg); }} />}
    </>
  );
}

function AddLead({ onClose, onDone }: { onClose: () => void; onDone: (l: Lead) => void }) {
  const [f, setF] = useState({ name: '', phone: '', source: 'walk-in', interest: '', consent: false, note: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await bapi<{ lead: Lead }>('/leads', { method: 'POST', body: f }); onDone(r.lead); }
    catch (e2) { setErr((e2 as Error).message); setBusy(false); }
  }
  return (
    <Modal title="Add a lead" sub="A walk-in, phone call or referral. Only message them on WhatsApp if they agreed." onClose={onClose}>
      <form onSubmit={submit}>
        {err && <div className="ad-msg err">{err}</div>}
        <div className="ad-form">
          <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus /></label>
          <label>WhatsApp number<input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" placeholder="98612 14269" required /></label>
          <label>Source<select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>{['walk-in', 'phone', 'referral', 'ad', 'website', 'qr', 'manual'].map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</select></label>
          <label>Interested in<input value={f.interest} onChange={(e) => setF({ ...f, interest: e.target.value })} placeholder="e.g. JEE coaching" /></label>
          <label className="wide">Note<input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Optional" /></label>
          <label className="wide" style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 500 }}>
            <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} style={{ width: 18, height: 18 }} />
            They agreed to get WhatsApp messages from us (required for reminders and follow-ups)
          </label>
        </div>
        <div className="ad-actions"><button type="button" className="ad-btn ghost" onClick={onClose}>Cancel</button><button className="ad-btn amber" disabled={busy}>{busy ? 'Adding…' : 'Add lead'}</button></div>
      </form>
    </Modal>
  );
}
