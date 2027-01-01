'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bapi, fmtT, initials, phoneFmt, stageOf, STAGES, SOURCE_LABEL, type Appt, type Lead, type Msg } from './bapi';
import { useBiz } from './BizShell';
import BookingModal from './BookingModal';
import { ago, useToast } from '../admin/ui';

type Conv = { phone: string; owner: 'bot' | 'human'; ownerUser: string | null; unread: number; lastMessageAt: string; lastPreview: string; lastDir: 'in' | 'out'; handoffReason: string; version: number; name: string | null; optedOut: boolean; noConsent?: boolean; stage: string | null; leadId: string | null; source: string | null };
type Thread = {
  contact: { phone: string; name: string | null; source: string; consent: { optIn: boolean; at: string | null; source: string; optOutAt: string | null }; createdAt: string; lastInboundAt: string | null };
  conv: Conv | null; lead: Lead | null; leads: Lead[]; appts: Appt[]; messages: Msg[]; channel: 'wishper' | 'meta'; windowOpen: boolean;
};
const COLORS = ['#3B6BF5', '#0E9F6E', '#E0457B', '#F2711C', '#8B5CF6', '#06B6D4', '#CA8A04'];
const colorOf = (p: string) => COLORS[[...p].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length];
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export default function Inbox() {
  const { tenant, user } = useBiz();
  const [convs, setConvs] = useState<Conv[] | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'reply' | 'bot' | 'mine'>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [th, setTh] = useState<Thread | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [booking, setBooking] = useState(false);
  const [ctx, setCtx] = useState(false);
  const [note, setNote] = useState('');
  const msgsRef = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const toastErr = toast.err;

  const loadList = useCallback(() => bapi<{ conversations: Conv[] }>('/inbox').then((r) => setConvs(r.conversations)).catch((e: Error) => toastErr(e.message)), [toastErr]);
  const loadThread = useCallback((phone: string) => bapi<Thread>(`/inbox/${phone}`).then((t) => setTh(t)).catch((e: Error) => toastErr(e.message)), [toastErr]);

  useEffect(() => {
    void loadList();
    try { const p = new URLSearchParams(location.search); const c = p.get('c'); if (c) setSel(c); const f = p.get('f'); if (f === 'reply') setFilter('reply'); } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!sel) { setTh(null); return; }
    setTh(null); void loadThread(sel);
    const h = setInterval(() => { void loadThread(sel); void loadList(); }, 8000);
    return () => clearInterval(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);
  useEffect(() => { const h = setInterval(() => { if (!sel) void loadList(); }, 12000); return () => clearInterval(h); }, [sel, loadList]);
  useEffect(() => { if (msgsRef.current) msgsRef.current.scrollTop = msgsRef.current.scrollHeight; }, [th?.messages.length]);

  const shown = useMemo(() => (convs || []).filter((c) => {
    if (filter === 'reply' && !(c.owner === 'human' && (c.lastDir === 'in' || c.ownerUser === 'bot'))) return false;
    if (filter === 'bot' && c.owner !== 'bot') return false;
    if (filter === 'mine' && c.ownerUser !== user.username) return false;
    const s = q.trim().toLowerCase();
    return !s || (c.name || '').toLowerCase().includes(s) || c.phone.includes(s.replace(/\D/g, '') || '¤') || c.lastPreview.toLowerCase().includes(s);
  }), [convs, filter, q, user.username]);

  async function act(body: Record<string, unknown>, ok?: string) {
    if (!sel) return;
    setBusy(true);
    try { const t = await bapi<Thread>(`/inbox/${sel}`, { method: 'POST', body }); setTh(t); void loadList(); if (ok) toast.ok(ok); return true; }
    catch (e) { toast.err((e as Error).message); return false; }
    finally { setBusy(false); }
  }
  async function send(template = false) {
    if (!text.trim()) return;
    if (await act({ action: 'reply', text, template })) setText('');
  }
  async function setStage(stage: string) {
    if (!th?.lead) return;
    let lostReason: string | undefined;
    if (stage === 'lost') { lostReason = prompt('Why is this lead lost? (e.g. Not interested, Price, Chose someone else)') || ''; if (!lostReason) return; }
    try { await bapi(`/leads/${th.lead.id}`, { method: 'PATCH', body: { stage, lostReason } }); toast.ok(`Stage: ${stageOf(stage).label}`); void loadThread(th.contact.phone); void loadList(); }
    catch (e) { toast.err((e as Error).message); }
  }

  const c = th?.conv, human = c?.owner === 'human';
  const needTemplate = th?.channel === 'meta' && !th.windowOpen;
  let lastDay = '';

  return (
    <>
      <div className={`bz-inbox ${sel ? 'chat' : ''} ${ctx ? 'ctx' : ''}`}>
        <div className="bz-list">
          <div className="bz-list-top">
            <input placeholder="Search name, number, message" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search chats" />
            <div className="ad-seg" style={{ width: '100%' }}>
              {([['all', 'All'], ['reply', 'Needs reply'], ['bot', 'Bot'], ['mine', 'Mine']] as const).map(([k, l]) => (
                <button key={k} className={filter === k ? 'on' : ''} style={{ flex: 1, padding: '6px 4px' }} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
          </div>
          <div className="bz-list-items">
            {!convs ? <div style={{ padding: 14 }}><div className="ad-skel" style={{ height: 300 }} /></div> : shown.length === 0 ? (
              <div className="ad-empty"><b>{convs.length ? 'Nothing here' : 'No chats yet'}</b>{convs.length ? 'Try another filter.' : 'Chats appear as soon as customers message your WhatsApp number.'}</div>
            ) : shown.map((v) => (
              <button key={v.phone} className={`bz-conv ${sel === v.phone ? 'on' : ''}`} onClick={() => { setSel(v.phone); setCtx(false); history.replaceState(null, '', `?c=${v.phone}`); }}>
                <span className="bz-av" style={{ background: colorOf(v.phone) }}>{initials(v.name || v.phone.slice(-2))}</span>
                <span className="mid">
                  <b><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.name || phoneFmt(v.phone)}</span><small>{ago(v.lastMessageAt).replace(' ago', '')}</small></b>
                  <p>{v.lastDir === 'out' ? '↪ ' : ''}{v.lastPreview || '…'}</p>
                  <span className="tags">
                    {v.owner === 'human' ? <span className="bz-chip" style={{ background: '#EFF6FF', color: '#1E40AF' }}>👤 {v.ownerUser === user.username ? 'You' : v.ownerUser === 'bot' ? 'Waiting' : v.ownerUser}</span> : <span className="bz-chip" style={{ background: '#F0FDF4', color: '#166534' }}>🤖 Bot</span>}
                    {v.stage && <span className="bz-chip" style={{ background: `${stageOf(v.stage).color}1a`, color: stageOf(v.stage).color }}>{stageOf(v.stage).label}</span>}
                    {v.optedOut && <span className="bz-chip" style={{ background: '#FDECEC', color: '#B42328' }}>Opted out</span>}
                  </span>
                </span>
                {v.unread > 0 && <span className="bz-unread">{v.unread}</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="bz-chat">
          {!sel ? <div className="bz-empty-chat"><div><div style={{ fontSize: 44 }}>💬</div><b>Pick a chat</b><p className="ad-small">The bot answers automatically. Take over any chat to reply yourself.</p></div></div> : !th ? <div className="bz-empty-chat"><div className="ad-skel" style={{ width: '80%', height: 300 }} /></div> : (
            <>
              <div className="bz-chat-head">
                <button className="ad-btn ghost sm bz-back" onClick={() => { setSel(null); history.replaceState(null, '', '?'); }}>←</button>
                <span className="bz-av" style={{ background: colorOf(th.contact.phone) }}>{initials(th.contact.name || th.contact.phone.slice(-2))}</span>
                <div className="grow"><b>{th.contact.name || phoneFmt(th.contact.phone)}</b><small>{phoneFmt(th.contact.phone)} · {SOURCE_LABEL[th.contact.source] || th.contact.source}</small></div>
                {human
                  ? <button className="ad-btn ghost sm" disabled={busy} onClick={() => void act({ action: 'resume', version: c?.version }, 'The bot is answering again')}>🤖 Hand back to bot</button>
                  : <button className="ad-btn sm" disabled={busy} onClick={() => void act({ action: 'takeover', version: c?.version }, 'You are handling this chat. The bot is paused.')}>👤 Take over</button>}
                {tenant.appointment && <button className="ad-btn amber sm" onClick={() => setBooking(true)}>📅 Book</button>}
                <button className="ad-btn ghost sm bz-info-btn" onClick={() => setCtx(!ctx)} title="Customer details">ⓘ Details</button>
              </div>
              {human ? <div className="bz-banner human">👤 {c?.ownerUser === 'bot' ? 'The bot handed this chat to your team and is staying quiet. No one has replied yet.' : `${c?.ownerUser === user.username ? 'You are' : `${c?.ownerUser} is`} handling this chat. The bot stays quiet until it’s handed back.`}{c?.handoffReason ? ` Reason: ${c.handoffReason}.` : ''}</div>
                : <div className="bz-banner bot">🤖 The bot is answering. Sending a reply takes the chat over.</div>}
              {!th.contact.consent.optIn && <div className="bz-banner warn">{th.contact.consent.optOutAt ? 'This customer opted out (STOP), so they get no reminders or follow-ups. Replies to their messages are fine.' : 'No WhatsApp consent recorded, so no reminders or follow-ups are sent. Record consent in the panel if they agreed.'}</div>}
              <div className="bz-msgs" ref={msgsRef}>
                {th.messages.length === 0 && <div className="bz-day">No messages yet</div>}
                {th.messages.map((m, i) => {
                  const d = dayLabel(m.at); const showDay = d !== lastDay; lastDay = d;
                  const kind = m.dir === 'in' ? 'in' : m.by.startsWith('staff') ? 'out staff' : m.by.startsWith('automation') ? 'out auto' : 'out';
                  const who = m.dir === 'in' ? '' : m.by.startsWith('staff:') ? m.by.slice(6) : m.by.startsWith('automation') ? 'Reminder' : m.by === 'system' ? 'System' : 'Bot';
                  return (
                    <div key={i} style={{ display: 'contents' }}>
                      {showDay && <div className="bz-day">{d}</div>}
                      <div className={`bz-bubble ${kind} ${m.status === 'failed' ? 'failed' : ''}`}>
                        {m.text}
                        <span className="meta">{who && `${who} · `}{fmtT(Date.parse(m.at))}{m.status === 'failed' ? ` · ⚠ not delivered${m.error ? `: ${m.error.slice(0, 60)}` : ''}` : m.dir === 'out' ? ' ✓' : ''}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="bz-compose">
                {needTemplate && <div className="ad-msg warn" style={{ margin: 0 }}>It’s been more than 24 hours since this customer wrote. WhatsApp allows only an approved template, so your text will be sent inside it.</div>}
                <div className="bz-compose-row">
                  <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={human ? 'Type a reply…' : 'Type a reply (this takes over from the bot)…'} aria-label="Reply"
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(needTemplate); } }} />
                  <button className="ad-btn green" disabled={busy || !text.trim()} onClick={() => void send(needTemplate)}>{needTemplate ? 'Send template' : 'Send'}</button>
                </div>
              </div>
            </>
          )}
        </div>

        <aside className="bz-side">
          {ctx && <button className="bz-x" style={{ justifySelf: 'end' }} onClick={() => setCtx(false)} aria-label="Close">×</button>}
          {!th ? <p className="ad-small">Customer details appear here.</p> : (
            <>
              <div>
                <h3>Customer</h3>
                <div className="bz-kv">
                  <div><span>Phone</span><b>{phoneFmt(th.contact.phone)}</b></div>
                  <div><span>Source</span><b>{SOURCE_LABEL[th.contact.source] || th.contact.source}</b></div>
                  <div><span>WhatsApp consent</span><b style={{ color: th.contact.consent.optIn ? '#0B7A55' : '#B42328' }}>{th.contact.consent.optIn ? 'Yes' : 'No'}</b></div>
                  <div><span>First contact</span><b>{new Date(th.contact.createdAt).toLocaleDateString('en-IN')}</b></div>
                </div>
                {!th.contact.consent.optIn && <button className="ad-btn ghost sm" style={{ marginTop: 8 }} onClick={() => { if (confirm('Record that this customer agreed to WhatsApp reminders?')) void act({ action: 'optin', note: 'Customer agreed, recorded from inbox' }, 'Consent recorded'); }}>Record consent</button>}
              </div>
              {th.lead && <div>
                <h3>Lead {th.lead.id}</h3>
                <select value={th.lead.stage} onChange={(e) => void setStage(e.target.value)} aria-label="Lead stage">
                  {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
                <div className="bz-kv" style={{ marginTop: 10 }}>
                  {th.lead.interest && <div><span>Interested in</span><b style={{ textAlign: 'right' }}>{th.lead.interest}</b></div>}
                  {Object.entries(th.lead.answers).map(([k, v]) => <div key={k}><span>{k[0].toUpperCase() + k.slice(1)}</span><b style={{ textAlign: 'right' }}>{v}</b></div>)}
                  {th.lead.orderCodes.length > 0 && <div><span>Orders</span><b>#{th.lead.orderCodes.join(', #')}</b></div>}
                </div>
                <a className="ad-btn ghost sm" style={{ marginTop: 10 }} href={`/app/leads?l=${th.lead.id}`}>Open lead →</a>
              </div>}
              {tenant.appointment && <div>
                <h3>Appointments</h3>
                {th.appts.length === 0 ? <p className="ad-small">None yet.</p> : (
                  <div className="ad-list">{th.appts.slice(0, 6).map((a) => (
                    <a key={a.id} href={`/app/calendar?a=${a.id}`}><span className="grow"><b>{new Date(a.start).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</b><small>{a.id} · {a.serviceName} · {a.state.replace('_', '-')}</small></span></a>
                  ))}</div>
                )}
              </div>}
              <div>
                <h3>Add a note</h3>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only your team sees this" style={{ minHeight: 60 }} />
                <button className="ad-btn ghost sm" style={{ marginTop: 6 }} disabled={!note.trim() || busy} onClick={async () => { if (await act({ action: 'note', note }, 'Note saved')) setNote(''); }}>Save note</button>
              </div>
            </>
          )}
        </aside>
      </div>
      {booking && th && <BookingModal prefill={{ phone: th.contact.phone, name: th.contact.name || '', source: 'whatsapp', consent: th.contact.consent.optIn }} onClose={() => setBooking(false)} onDone={(_a, msg) => { setBooking(false); toast.ok(msg); void loadThread(th.contact.phone); }} />}
      {toast.node}
    </>
  );
}
