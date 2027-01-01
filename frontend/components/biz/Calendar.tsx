'use client';

import { useEffect, useMemo, useState } from 'react';
import { bapi, addDays, fmtD, fmtT, localDate, localMin, phoneFmt, SOURCE_LABEL, type Appt, type Service, type Staff } from './bapi';
import { useBiz } from './BizShell';
import BookingModal from './BookingModal';
import { Modal, useToast } from '../admin/ui';

type Cal = { today: string; from: string; days: number; offset: number; appts: Appt[]; staff: Staff[]; services: Service[]; hours: Record<string, [string, string][]>; onlyStaff: string | null };
type View = 'week' | 'day' | 'agenda';
const HOUR_PX = 60;
const hm = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const STATE: Record<Appt['state'], [string, string]> = { confirmed: ['Confirmed', '#3B6BF5'], checked_in: ['Checked in', '#8B5CF6'], attended: ['Attended', '#0E9F6E'], no_show: ['No-show', '#E5484D'], cancelled: ['Cancelled', '#94A3B8'] };
const monday = (d: string) => { const dow = new Date(`${d}T00:00:00Z`).getUTCDay(); return addDays(d, dow === 0 ? -6 : 1 - dow); };

/** Side-by-side lanes for overlapping appointments in one column. */
function lanes(items: Appt[]) {
  const sorted = [...items].sort((a, b) => a.start.localeCompare(b.start));
  const out: { a: Appt; lane: number; of: number }[] = [];
  let cluster: { a: Appt; lane: number }[] = [], ends: number[] = [], clusterEnd = 0;
  const flush = () => { const of = Math.max(1, ends.length); cluster.forEach((c) => out.push({ ...c, of })); cluster = []; ends = []; };
  for (const a of sorted) {
    const s = Date.parse(a.start), e = Date.parse(a.end);
    if (cluster.length && s >= clusterEnd) flush();
    let lane = ends.findIndex((x) => x <= s);
    if (lane < 0) { lane = ends.length; ends.push(e); } else ends[lane] = e;
    cluster.push({ a, lane }); clusterEnd = Math.max(clusterEnd, e);
  }
  flush();
  return out;
}

export default function Calendar() {
  const { user, tenant } = useBiz();
  const [view, setView] = useState<View>('week');
  const [anchor, setAnchor] = useState<string | null>(null);
  const [cal, setCal] = useState<Cal | null>(null);
  const [staffF, setStaffF] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [resched, setResched] = useState<Appt | null>(null);
  const toast = useToast();
  const canBook = user.role !== 'staff';

  useEffect(() => {
    if (matchMedia('(max-width: 860px)').matches) setView('agenda');
    try { const p = new URLSearchParams(location.search); if (p.get('new') && canBook) setBooking(true); const a = p.get('a'); if (a) setOpenId(a); } catch { /* ignore */ }
  }, [canBook]);

  const from = useMemo(() => {
    const a = anchor || cal?.today || localDate(Date.now());
    return view === 'week' ? monday(a) : a;
  }, [anchor, cal?.today, view]);
  const days = view === 'week' ? 7 : view === 'day' ? 1 : 14;

  const load = () => bapi<Cal>(`/calendar?from=${from}&days=${days}`).then(setCal).catch((e: Error) => toast.err(e.message));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); const h = setInterval(load, 30000); return () => clearInterval(h); }, [from, days]);

  const off = (cal?.offset ?? 330) * 60000;
  const appts = (cal?.appts || []).filter((a) => (showCancelled || a.state !== 'cancelled') && (!staffF || a.staffId === staffF));
  const open = openId ? cal?.appts.find((a) => a.id === openId) || null : null;
  const staffColor = (id: string) => cal?.staff.find((s) => s.id === id)?.color || '#3B6BF5';

  // visible hour range: opening hours (and any appointments) across the shown days
  const range = useMemo(() => {
    if (!cal) return [8, 21];
    let lo = 24 * 60, hi = 0;
    for (let i = 0; i < 7; i++) for (const [a, b] of cal.hours[String(i)] || []) { lo = Math.min(lo, hm(a)); hi = Math.max(hi, hm(b)); }
    for (const s of cal.staff) if (s.hours) for (let i = 0; i < 7; i++) for (const [a, b] of s.hours[String(i)] || []) { lo = Math.min(lo, hm(a)); hi = Math.max(hi, hm(b)); }
    for (const a of cal.appts) { lo = Math.min(lo, localMin(Date.parse(a.start), off)); hi = Math.max(hi, localMin(Date.parse(a.end), off)); }
    if (hi <= lo) return [8, 21];
    return [Math.max(0, Math.floor(lo / 60)), Math.min(24, Math.ceil(hi / 60))];
  }, [cal, off]);
  const [h0, h1] = range;
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i);

  const columns: { key: string; title: string; sub: string; date: string; staffId?: string; today?: boolean }[] = !cal ? [] : view === 'week'
    ? Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i); return { key: d, date: d, title: new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }), sub: new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }), today: d === cal.today }; })
    : (cal.staff.filter((s) => s.active && (!staffF || s.id === staffF) && (!cal.onlyStaff || s.id === cal.onlyStaff))).map((s) => ({ key: s.id, date: from, staffId: s.id, title: s.name, sub: s.title }));

  const closed = (date: string, hour: number, staffId?: string) => {
    if (!cal) return false;
    const dow = String(new Date(`${date}T00:00:00Z`).getUTCDay());
    const st = staffId ? cal.staff.find((s) => s.id === staffId) : null;
    const rs = (st?.hours ? st.hours[dow] : cal.hours[dow]) || [];
    return !rs.some(([a, b]) => hm(a) < (hour + 1) * 60 && hm(b) > hour * 60);
  };

  const nowMin = localMin(Date.now(), off);
  const title = view === 'week' ? `${fmtD(from)} – ${fmtD(addDays(from, 6))}` : view === 'day' ? fmtD(from, cal?.today) : `Next 14 days from ${fmtD(from, cal?.today)}`;
  const step = view === 'week' ? 7 : view === 'day' ? 1 : 14;

  return (
    <>
      <div className="ad-head">
        <div><h1>Calendar</h1><p>{cal?.onlyStaff ? 'Your appointments.' : 'All appointments. Bookings from WhatsApp appear here instantly.'} Times in IST.</p></div>
        {canBook && <div className="ad-head-r"><button className="ad-btn amber" onClick={() => setBooking(true)}>＋ New booking</button></div>}
      </div>
      {!tenant.appointment && cal && cal.services.length === 0 && <div className="ad-msg warn">This calendar is for appointment bookings. Add services and staff in <a href="/app/setup"><u>Services &amp; staff</u></a> to use it.</div>}
      <div className="bz-cal-top">
        <button className="ad-btn ghost sm" onClick={() => setAnchor(addDays(from, -step))} aria-label="Previous">‹</button>
        <button className="ad-btn ghost sm" onClick={() => setAnchor(cal?.today || null)}>Today</button>
        <button className="ad-btn ghost sm" onClick={() => setAnchor(addDays(from, step))} aria-label="Next">›</button>
        <h2>{title}</h2>
        <div className="ad-seg">{(['day', 'week', 'agenda'] as const).map((v) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}</div>
        {!cal?.onlyStaff && <select value={staffF} onChange={(e) => setStaffF(e.target.value)} style={{ maxWidth: 200 }} aria-label="Staff filter">
          <option value="">All staff</option>{cal?.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>}
        <label className="ad-small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} />Show cancelled</label>
      </div>
      {cal && cal.staff.length > 1 && <div className="bz-legend" style={{ marginBottom: 10 }}>{cal.staff.map((s) => <span key={s.id} style={{ ['--c' as string]: s.color }}>{s.name}</span>)}</div>}

      {!cal ? <div className="ad-skel" style={{ height: 520 }} /> : view === 'agenda' ? (
        <div className="bz-agenda">
          {Array.from({ length: days }, (_, i) => addDays(from, i)).map((d) => {
            const items = appts.filter((a) => localDate(Date.parse(a.start), off) === d);
            if (!items.length) return null;
            return (
              <div key={d} className="bz-agenda-day">
                <h3>{fmtD(d, cal.today)} <span className="ad-small">· {items.length}</span></h3>
                <div style={{ display: 'grid', gap: 8 }}>{items.map((a) => (
                  <div key={a.id} className="bz-agenda-item" style={{ borderLeftColor: staffColor(a.staffId) }} onClick={() => setOpenId(a.id)}>
                    <span className="t">{fmtT(Date.parse(a.start), off)}</span>
                    <span className="grow"><b>{a.name}</b><small>{a.serviceName} · {a.staffName} · {a.id}</small></span>
                    <span className="bz-chip" style={{ background: `${STATE[a.state][1]}1a`, color: STATE[a.state][1] }}>{STATE[a.state][0]}</span>
                  </div>
                ))}</div>
              </div>
            );
          })}
          {appts.length === 0 && <div className="ad-card"><div className="ad-empty"><b>No appointments</b>Nothing booked in the next 14 days yet.</div></div>}
        </div>
      ) : columns.length === 0 ? <div className="ad-card"><div className="ad-empty"><b>No staff yet</b>Add staff in Services &amp; staff.</div></div> : (
        <div className="bz-week">
          <div className="bz-grid" style={{ gridTemplateColumns: `64px repeat(${columns.length}, minmax(${view === 'day' ? 180 : 110}px, 1fr))` }}>
            <div className="bz-gh corner" />
            {columns.map((c) => <div key={c.key} className={`bz-gh ${c.today ? 'today' : ''}`}>{c.title}<small>{c.sub}</small></div>)}
            <div style={{ display: 'grid', gridTemplateRows: `repeat(${hours.length}, ${HOUR_PX}px)` }}>
              {hours.map((h) => <div key={h} className="bz-hour">{((h + 11) % 12) + 1} {h >= 12 ? 'pm' : 'am'}</div>)}
            </div>
            {columns.map((c) => {
              const items = appts.filter((a) => localDate(Date.parse(a.start), off) === c.date && (!c.staffId || a.staffId === c.staffId));
              return (
                <div key={c.key} className="bz-col-day" style={{ display: 'grid', gridTemplateRows: `repeat(${hours.length}, ${HOUR_PX}px)` }}>
                  {hours.map((h) => <div key={h} className={`bz-cell ${closed(c.date, h, c.staffId) ? 'closed' : ''}`} />)}
                  {c.date === cal.today && nowMin >= h0 * 60 && nowMin <= h1 * 60 && <div className="bz-now" style={{ top: ((nowMin - h0 * 60) / 60) * HOUR_PX }} />}
                  {lanes(items).map(({ a, lane, of }) => {
                    const s = localMin(Date.parse(a.start), off), e = localMin(Date.parse(a.end), off), col = staffColor(a.staffId);
                    return (
                      <div key={a.id} className={`bz-appt ${a.state} ${((e - s) / 60) * HOUR_PX < 38 ? 'short' : ''}`} onClick={() => setOpenId(a.id)} title={`${a.name} · ${a.serviceName} · ${a.staffName}`}
                        style={{ top: ((s - h0 * 60) / 60) * HOUR_PX + 1, height: Math.max(22, ((e - s) / 60) * HOUR_PX - 2), left: `calc(${(lane / of) * 100}% + 3px)`, width: `calc(${100 / of}% - 6px)`, right: 'auto', background: `${col}1f`, borderLeftColor: col }}>
                        <b>{a.name}</b><span>{fmtT(Date.parse(a.start), off)} · {a.serviceName}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {open && <ApptModal a={open} off={off} canEdit={canBook} onClose={() => { setOpenId(null); history.replaceState(null, '', location.pathname); }}
        onChanged={(msg) => { toast.ok(msg); void load(); }} onError={(m) => toast.err(m)} onReschedule={() => { setResched(open); setOpenId(null); }} />}
      {booking && <BookingModal onClose={() => setBooking(false)} onDone={(a, msg) => { setBooking(false); toast.ok(msg); setAnchor(localDate(Date.parse(a.start), off)); void load(); }} />}
      {resched && <BookingModal reschedule={resched} onClose={() => setResched(null)} onDone={(a, msg) => { setResched(null); toast.ok(msg); setAnchor(localDate(Date.parse(a.start), off)); void load(); }} />}
      {toast.node}
    </>
  );
}

function ApptModal({ a, off, canEdit, onClose, onChanged, onError, onReschedule }: { a: Appt; off: number; canEdit: boolean; onClose: () => void; onChanged: (m: string) => void; onError: (m: string) => void; onReschedule: () => void }) {
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [notify, setNotify] = useState(true);
  const started = Date.parse(a.start) <= Date.now() + 30 * 60000;
  async function act(action: string, extra: Record<string, unknown> = {}, ok = 'Saved') {
    setBusy(true);
    try {
      const r = await bapi<{ appt: Appt; notified: { sent: boolean; reason?: string } }>(`/calendar/${a.id}`, { method: 'POST', body: { action, version: a.version, ...extra } });
      onChanged(`${ok}${r.notified.sent ? ' Customer told on WhatsApp.' : ''}`);
      onClose();
    } catch (e) { onError((e as Error).message); setBusy(false); }
  }
  const [label, color] = STATE[a.state];
  return (
    <Modal title={`${a.name} · ${a.id}`} sub={`${a.serviceName} with ${a.staffName}`} onClose={onClose}>
      <div className="ad-info" style={{ marginBottom: 16 }}>
        <div><span>When</span><b>{new Date(a.start).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, {fmtT(Date.parse(a.start), off)}–{fmtT(Date.parse(a.end), off)}</b></div>
        <div><span>Status</span><b><span className="bz-chip" style={{ background: `${color}1a`, color }}>{label}</span></b></div>
        <div><span>Customer</span><b>{phoneFmt(a.phone)}</b></div>
        <div><span>Booked via</span><b>{SOURCE_LABEL[a.source] || a.source}</b></div>
        <div><span>Price</span><b>{a.price ? `₹${a.price}` : 'Free'}</b></div>
        <div><span>Changes</span><b>v{a.version}</b></div>
      </div>
      {a.notes && <p className="ad-small" style={{ marginBottom: 12 }}>📝 {a.notes}</p>}
      {!cancelling ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {a.state === 'confirmed' && <button className="ad-btn sm" disabled={busy} onClick={() => void act('checkin', {}, 'Checked in.')}>Check in</button>}
          {['confirmed', 'checked_in', 'no_show'].includes(a.state) && <button className="ad-btn green sm" disabled={busy || !started} title={started ? '' : 'Available once the appointment starts'} onClick={() => void act('attended', {}, 'Marked attended.')}>✓ Attended</button>}
          {['confirmed', 'checked_in', 'attended'].includes(a.state) && <button className="ad-btn danger sm" disabled={busy || !started} title={started ? '' : 'Available once the appointment starts'} onClick={() => void act('no_show', {}, 'Marked no-show.')}>No-show</button>}
          {canEdit && a.state === 'confirmed' && <button className="ad-btn ghost sm" disabled={busy} onClick={onReschedule}>🔁 Reschedule</button>}
          {canEdit && a.state === 'confirmed' && <button className="ad-btn ghost sm" disabled={busy} onClick={() => setCancelling(true)}>Cancel</button>}
          {canEdit && <a className="ad-btn ghost sm" href={`/app/inbox?c=${a.phone}`}>💬 Chat</a>}
        </div>
      ) : (
        <div className="ad-card" style={{ padding: 14, background: '#FFF8F8', borderColor: '#F6C9CB' }}>
          <div className="ad-form">
            <label className="wide">Reason (optional, shown to the customer)<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Doctor unavailable" autoFocus /></label>
            <label className="wide" style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} style={{ width: 18, height: 18 }} />Tell the customer on WhatsApp</label>
          </div>
          <div className="ad-actions"><button className="ad-btn ghost sm" onClick={() => setCancelling(false)}>Keep it</button><button className="ad-btn danger sm" disabled={busy} onClick={() => void act('cancel', { reason, notify }, 'Cancelled.')}>Cancel appointment</button></div>
        </div>
      )}
      <div style={{ marginTop: 18 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>History</div>
        <div className="bz-timeline">{[...a.history].reverse().map((h, i) => (
          <div key={i}><b>{h.action.replace(/_/g, ' ')}</b>{h.note ? <span> · {h.note.replace(/^from (\S+)$/, (_m, iso) => `from ${new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`)}</span> : null}<small>{h.by} · {new Date(h.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></div>
        ))}</div>
      </div>
    </Modal>
  );
}
