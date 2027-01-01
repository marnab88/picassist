'use client';

import { useEffect, useState } from 'react';
import { bapi, type Service, type Staff } from './bapi';
import { Skeleton, useToast } from '../admin/ui';

type Hours = Record<string, [string, string][]>;
type TimeOff = { id: string; staffId: string | null; date: string; from: string | null; to: string | null; note: string };
type Settings = { utcOffsetMinutes: number; slotStepMin: number; holdMinutes: number; leadTimeMin: number; horizonDays: number; cancelCutoffHours: number; maxOffer: number };
type S = { services: Service[]; staff: Staff[]; hours: Hours; timeOff: TimeOff[]; settings: Settings };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TABS = ['Services', 'Staff', 'Opening hours', 'Holidays & time off', 'Booking rules'] as const;
const COLORS = ['#3B6BF5', '#0E9F6E', '#E0457B', '#F2711C', '#8B5CF6', '#06B6D4', '#CA8A04'];

function HoursEditor({ hours, onChange }: { hours: Hours; onChange: (h: Hours) => void }) {
  return (
    <div className="bz-hours">
      {[1, 2, 3, 4, 5, 6, 0].map((i) => {
        const rs = hours[String(i)] || [];
        const set = (next: [string, string][]) => onChange({ ...hours, [String(i)]: next });
        return (
          <div key={i} className="bz-hours-row">
            <b style={{ fontSize: 13.5 }}>{DAYS[i].slice(0, 3)}</b>
            <div className="bz-ranges">
              {rs.length === 0 && <span className="ad-small">Closed</span>}
              {rs.map((r, k) => (
                <span key={k} className="bz-range">
                  <input type="time" value={r[0]} onChange={(e) => set(rs.map((x, j) => (j === k ? [e.target.value, x[1]] : x)))} aria-label={`${DAYS[i]} from`} />–
                  <input type="time" value={r[1]} onChange={(e) => set(rs.map((x, j) => (j === k ? [x[0], e.target.value] : x)))} aria-label={`${DAYS[i]} to`} />
                  <button type="button" className="bz-x" style={{ width: 26, height: 26, fontSize: 14 }} onClick={() => set(rs.filter((_, j) => j !== k))} aria-label="Remove">×</button>
                </span>
              ))}
              {rs.length < 3 && <button type="button" className="ad-btn ghost sm" onClick={() => set([...rs, rs.length ? ['16:00', '20:00'] : ['10:00', '19:00']])}>＋ {rs.length ? 'Add a break' : 'Open'}</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Setup() {
  const [s, setS] = useState<S | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Services');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => { bapi<S>('/setup').then(setS).catch((e: Error) => toast.err(e.message)); }, [toast.err]);
  const up = (p: Partial<S>) => { setS((x) => (x ? { ...x, ...p } : x)); setDirty(true); };

  async function save() {
    if (!s) return;
    setBusy(true);
    try { setS(await bapi<S>('/setup', { method: 'PUT', body: s })); setDirty(false); toast.ok('Saved. The bot uses the new setup right away.'); }
    catch (e) { toast.err((e as Error).message); }
    finally { setBusy(false); }
  }

  if (!s) return <Skeleton h={400} />;
  return (
    <>
      <div className="ad-head">
        <div><h1>Services &amp; staff</h1><p>What customers can book, who does it, and when. The bot only offers times that fit all of this.</p></div>
        <div className="ad-head-r"><button className="ad-btn amber" disabled={busy || !dirty} onClick={() => void save()}>{busy ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</button></div>
      </div>
      <div className="ad-tabs" role="tablist">{TABS.map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>

      {tab === 'Services' && (
        <section className="ad-card">
          <h2>Services <button className="ad-btn sm" style={{ marginLeft: 'auto' }} onClick={() => up({ services: [...s.services, { code: '', name: 'New service', duration: 30, buffer: 0, price: 0, staffIds: [], active: true }] })}>＋ Add service</button></h2>
          <p className="sub">Duration is the appointment length; buffer is clean-up or travel time kept free after it.</p>
          <div className="ad-table-wrap"><table className="ad-table">
            <thead><tr><th>On</th><th>Name</th><th style={{ width: 100 }}>Minutes</th><th style={{ width: 100 }}>Buffer</th><th style={{ width: 110 }}>Price ₹</th><th>Who can do it</th><th /></tr></thead>
            <tbody>{s.services.map((v, i) => {
              const set = (p: Partial<Service>) => up({ services: s.services.map((x, j) => (j === i ? { ...x, ...p } : x)) });
              return (
                <tr key={i}>
                  <td><input type="checkbox" checked={v.active} onChange={(e) => set({ active: e.target.checked })} style={{ width: 18, height: 18 }} aria-label="Bookable" /></td>
                  <td><input value={v.name} onChange={(e) => set({ name: e.target.value })} /><input value={v.description || ''} onChange={(e) => set({ description: e.target.value })} placeholder="Short description (optional)" style={{ marginTop: 6, fontSize: 12.5 }} /></td>
                  <td><input type="number" min={5} step={5} value={v.duration} onChange={(e) => set({ duration: Number(e.target.value) })} /></td>
                  <td><input type="number" min={0} step={5} value={v.buffer} onChange={(e) => set({ buffer: Number(e.target.value) })} /></td>
                  <td><input type="number" min={0} value={v.price} onChange={(e) => set({ price: Number(e.target.value) })} /><input value={v.priceNote || ''} onChange={(e) => set({ priceNote: e.target.value })} placeholder="e.g. Free" style={{ marginTop: 6, fontSize: 12.5 }} /></td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <button type="button" className={`ad-badge ${v.staffIds.length === 0 ? 'active' : 'plain'}`} style={{ border: 0, cursor: 'pointer' }} onClick={() => set({ staffIds: [] })}>Everyone</button>
                      {s.staff.map((st) => {
                        const on = v.staffIds.includes(st.id);
                        return <button type="button" key={st.id} className={`ad-badge ${on ? 'active' : 'plain'}`} style={{ border: 0, cursor: 'pointer' }} onClick={() => set({ staffIds: on ? v.staffIds.filter((x) => x !== st.id) : [...v.staffIds, st.id] })}>{st.name}</button>;
                      })}
                    </div>
                  </td>
                  <td><button className="ad-btn danger sm" onClick={() => { if (confirm(`Remove ${v.name}? Existing appointments keep their details.`)) up({ services: s.services.filter((_, j) => j !== i) }); }}>Remove</button></td>
                </tr>
              );
            })}</tbody>
          </table></div>
          {s.services.length === 0 && <div className="ad-empty"><b>No services yet</b>Add what customers can book, like “Consultation, 15 min”.</div>}
        </section>
      )}

      {tab === 'Staff' && (
        <div className="ad-grid">
          <section className="ad-card">
            <h2>Staff <button className="ad-btn sm" style={{ marginLeft: 'auto' }} onClick={() => up({ staff: [...s.staff, { id: '', name: 'New staff', phone: '', title: '', active: true, hours: null, color: COLORS[s.staff.length % COLORS.length] }] })}>＋ Add staff</button></h2>
            <p className="sub">People customers book with. Leave custom hours off to use the opening hours.</p>
            {s.staff.length === 0 && <div className="ad-empty"><b>No staff yet</b>Add at least one person to take bookings.</div>}
          </section>
          {s.staff.map((st, i) => {
            const set = (p: Partial<Staff>) => up({ staff: s.staff.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <section key={i} className="ad-card" style={{ borderLeft: `4px solid ${st.color}` }}>
                <div className="ad-form">
                  <label>Name<input value={st.name} onChange={(e) => set({ name: e.target.value })} /></label>
                  <label>Title<input value={st.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. MBBS, Senior stylist" /></label>
                  <label>WhatsApp (optional)<input value={st.phone} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" /></label>
                  <label>Colour<div style={{ display: 'flex', gap: 6, marginTop: 6 }}>{COLORS.map((c) => <button type="button" key={c} onClick={() => set({ color: c })} aria-label={c} style={{ width: 28, height: 28, borderRadius: 8, background: c, border: st.color === c ? '3px solid #12162B' : '2px solid #fff', boxShadow: '0 0 0 1px #E6E9F2' }} />)}</div></label>
                  <label className="wide" style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" checked={st.active} onChange={(e) => set({ active: e.target.checked })} style={{ width: 18, height: 18 }} />Taking bookings</label>
                  <label className="wide" style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" checked={Boolean(st.hours)} onChange={(e) => set({ hours: e.target.checked ? JSON.parse(JSON.stringify(s.hours)) : null })} style={{ width: 18, height: 18 }} />Own working hours (inside opening hours)</label>
                </div>
                {st.hours && <div style={{ marginTop: 14 }}><HoursEditor hours={st.hours} onChange={(h) => set({ hours: h })} /></div>}
                <div className="ad-actions"><button className="ad-btn danger sm" onClick={() => { if (confirm(`Remove ${st.name}? Their existing appointments stay on the calendar.`)) up({ staff: s.staff.filter((_, j) => j !== i) }); }}>Remove</button></div>
              </section>
            );
          })}
        </div>
      )}

      {tab === 'Opening hours' && (
        <section className="ad-card" style={{ maxWidth: 760 }}>
          <h2>Opening hours</h2><p className="sub">Times in IST. Add a break to split the day (for example 9:30–1:30 and 4–8).</p>
          <HoursEditor hours={s.hours} onChange={(h) => up({ hours: h })} />
        </section>
      )}

      {tab === 'Holidays & time off' && (
        <section className="ad-card">
          <h2>Holidays &amp; time off <button className="ad-btn sm" style={{ marginLeft: 'auto' }} onClick={() => up({ timeOff: [...s.timeOff, { id: '', staffId: null, date: new Date(Date.now() + 864e5).toISOString().slice(0, 10), from: null, to: null, note: 'Holiday' }] })}>＋ Add</button></h2>
          <p className="sub">Closed days for everyone, or leave for one person. Leave the times empty for the whole day. Existing bookings are not cancelled automatically.</p>
          {s.timeOff.length === 0 ? <div className="ad-empty"><b>Nothing planned</b>Add festivals, holidays or leave here.</div> : (
            <div className="ad-table-wrap"><table className="ad-table">
              <thead><tr><th>Date</th><th>Who</th><th>From</th><th>To</th><th>Note</th><th /></tr></thead>
              <tbody>{[...s.timeOff].sort((a, b) => a.date.localeCompare(b.date)).map((t) => {
                const i = s.timeOff.indexOf(t);
                const set = (p: Partial<TimeOff>) => up({ timeOff: s.timeOff.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                return (
                  <tr key={i}>
                    <td><input type="date" value={t.date} onChange={(e) => set({ date: e.target.value })} /></td>
                    <td><select value={t.staffId || ''} onChange={(e) => set({ staffId: e.target.value || null })}><option value="">Whole business</option>{s.staff.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}</select></td>
                    <td><input type="time" value={t.from || ''} onChange={(e) => set({ from: e.target.value || null })} /></td>
                    <td><input type="time" value={t.to || ''} onChange={(e) => set({ to: e.target.value || null })} /></td>
                    <td><input value={t.note} onChange={(e) => set({ note: e.target.value })} /></td>
                    <td><button className="ad-btn danger sm" onClick={() => up({ timeOff: s.timeOff.filter((_, j) => j !== i) })}>Remove</button></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </section>
      )}

      {tab === 'Booking rules' && (
        <section className="ad-card" style={{ maxWidth: 760 }}>
          <h2>Booking rules</h2><p className="sub">How the bot offers and holds times.</p>
          <div className="ad-form">
            <label>Time slot step<select value={s.settings.slotStepMin} onChange={(e) => up({ settings: { ...s.settings, slotStepMin: Number(e.target.value) } })}>{[5, 10, 15, 20, 30, 60].map((n) => <option key={n} value={n}>Every {n} min</option>)}</select></label>
            <label>Earliest booking <em>minutes from now</em><input type="number" min={0} value={s.settings.leadTimeMin} onChange={(e) => up({ settings: { ...s.settings, leadTimeMin: Number(e.target.value) } })} /></label>
            <label>Book up to <em>days ahead</em><input type="number" min={1} max={90} value={s.settings.horizonDays} onChange={(e) => up({ settings: { ...s.settings, horizonDays: Number(e.target.value) } })} /></label>
            <label>Hold a chosen time for <em>minutes</em><input type="number" min={2} max={30} value={s.settings.holdMinutes} onChange={(e) => up({ settings: { ...s.settings, holdMinutes: Number(e.target.value) } })} /></label>
            <label>Customers can cancel up to <em>hours before</em><input type="number" min={0} max={72} value={s.settings.cancelCutoffHours} onChange={(e) => up({ settings: { ...s.settings, cancelCutoffHours: Number(e.target.value) } })} /></label>
            <label>Times offered per day <em>in one message</em><input type="number" min={3} max={10} value={s.settings.maxOffer} onChange={(e) => up({ settings: { ...s.settings, maxOffer: Number(e.target.value) } })} /></label>
          </div>
        </section>
      )}
      {dirty && <div className="ad-toast" style={{ background: '#1B1300', display: 'flex', gap: 12, alignItems: 'center' }}>Unsaved changes <button className="ad-btn amber sm" onClick={() => void save()} disabled={busy}>Save</button></div>}
      {toast.node}
    </>
  );
}
