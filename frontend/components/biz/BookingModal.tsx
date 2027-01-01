'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { bapi, addDays, localDate, SOURCE_LABEL, type Appt, type Service, type Staff } from './bapi';
import { Modal } from '../admin/ui';

type Slot = { time: string; label: string; staffId: string; staffName: string };

/** New booking (walk-in / phone / from a chat) or reschedule of an existing appointment. */
export default function BookingModal({ onClose, onDone, prefill, reschedule }: {
  onClose: () => void; onDone: (a: Appt, note: string) => void;
  prefill?: { phone?: string; name?: string; source?: string; consent?: boolean };
  reschedule?: Appt;
}) {
  const [setup, setSetup] = useState<{ services: Service[]; staff: Staff[]; today: string } | null>(null);
  const [f, setF] = useState({ phone: prefill?.phone || '', name: prefill?.name || '', serviceCode: reschedule?.serviceCode || '', staffId: reschedule?.staffId || '', date: '', time: '', source: prefill?.source || 'walk-in', consent: prefill?.consent ?? true, notes: '', notify: true });
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    bapi<{ services: Service[]; staff: Staff[]; today: string }>('/calendar?days=1').then((r) => {
      setSetup(r);
      setF((x) => ({ ...x, date: x.date || r.today, serviceCode: x.serviceCode || r.services.find((s) => s.active)?.code || '' }));
    }).catch((e: Error) => setErr(e.message));
  }, []);

  const svc = setup?.services.find((s) => s.code === f.serviceCode);
  const eligible = setup ? setup.staff.filter((s) => s.active && (!svc || !svc.staffIds.length || svc.staffIds.includes(s.id))) : [];

  useEffect(() => {
    if (!f.serviceCode || !f.date) return;
    setSlots(null);
    const q = new URLSearchParams({ service: f.serviceCode, date: f.date, ...(f.staffId ? { staff: f.staffId } : {}), ...(reschedule ? { exclude: reschedule.id } : {}) });
    bapi<{ slots: Slot[] }>(`/availability?${q}`).then((r) => setSlots(r.slots)).catch((e: Error) => { setSlots([]); setErr(e.message); });
  }, [f.serviceCode, f.staffId, f.date, reschedule]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const pick = slots?.find((s) => s.time === f.time);
    if (!pick) { setErr('Pick a time'); return; }
    setBusy(true); setErr('');
    try {
      if (reschedule) {
        const r = await bapi<{ appt: Appt; notified: { sent: boolean; reason?: string } }>(`/calendar/${reschedule.id}`, { method: 'POST', body: { action: 'reschedule', date: f.date, time: f.time, staffId: f.staffId || pick.staffId, notify: f.notify, version: reschedule.version } });
        onDone(r.appt, r.notified.sent ? 'Rescheduled. Customer told on WhatsApp.' : `Rescheduled.${f.notify ? ` Not sent on WhatsApp: ${r.notified.reason}.` : ''}`);
      } else {
        const r = await bapi<{ appt: Appt; notified: { sent: boolean; reason?: string } }>('/calendar', { method: 'POST', body: { ...f, staffId: f.staffId || pick.staffId } });
        onDone(r.appt, r.notified.sent ? `Booked ${r.appt.id}. Confirmation sent on WhatsApp.` : `Booked ${r.appt.id}.${f.notify ? ` No WhatsApp confirmation: ${r.notified.reason}.` : ''}`);
      }
    } catch (e2) {
      setErr((e2 as Error).message); setBusy(false);
      if ((e2 as { status?: number }).status === 409) setF((x) => ({ ...x, time: '' }));
    }
  }

  const days = setup ? Array.from({ length: 14 }, (_, i) => addDays(setup.today, i)) : [];
  return (
    <Modal title={reschedule ? `Reschedule ${reschedule.id}` : 'New booking'} sub={reschedule ? `${reschedule.name} · ${reschedule.serviceName}` : 'Walk-in, phone call or a chat. The time is checked live, so it can’t double-book.'} onClose={onClose}>
      {!setup ? <div className="ad-skel" style={{ height: 260 }} /> : setup.services.filter((s) => s.active).length === 0 ? (
        <div className="ad-empty"><b>No services yet</b>Add services and staff in <a href="/app/setup" style={{ color: '#3B6BF5' }}>Services &amp; staff</a> first.</div>
      ) : (
        <form onSubmit={submit}>
          {err && <div className="ad-msg err">{err}</div>}
          <div className="ad-form">
            {!reschedule && <>
              <label>Customer WhatsApp<input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" placeholder="98612 14269" required /></label>
              <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Customer name" /></label>
              <label>Service
                <select value={f.serviceCode} onChange={(e) => setF({ ...f, serviceCode: e.target.value, staffId: '', time: '' })}>
                  {setup.services.filter((s) => s.active).map((s) => <option key={s.code} value={s.code}>{s.name} · {s.duration} min{s.price ? ` · ₹${s.price}` : ''}</option>)}
                </select>
              </label>
            </>}
            <label>Staff
              <select value={f.staffId} onChange={(e) => setF({ ...f, staffId: e.target.value, time: '' })}>
                <option value="">Any available</option>
                {eligible.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className={reschedule ? '' : 'wide'}>Day
              <select value={f.date} onChange={(e) => setF({ ...f, date: e.target.value, time: '' })}>
                {days.map((d, i) => <option key={d} value={d}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}</option>)}
              </select>
            </label>
            <div className="wide">
              <div style={{ fontSize: 13, fontWeight: 600, color: '#3A4062', marginBottom: 6 }}>Free times {slots && <span className="ad-small">({slots.length})</span>}</div>
              {!slots ? <div className="ad-skel" style={{ height: 40 }} /> : slots.length === 0 ? <p className="ad-small">No free times that day. Try another day or staff member.</p> : (
                <div className="bz-slots">{slots.map((s) => (
                  <button type="button" key={`${s.time}-${s.staffId}`} className={f.time === s.time ? 'on' : ''} onClick={() => setF({ ...f, time: s.time, staffId: f.staffId || s.staffId })} title={s.staffName}>{s.label}</button>
                ))}</div>
              )}
            </div>
            {!reschedule && <>
              <label>Source
                <select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
                  {['walk-in', 'phone', 'whatsapp', 'referral', 'ad', 'website', 'manual'].map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
                </select>
              </label>
              <label>Notes<input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Optional" /></label>
              <label className="wide" style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 500 }}>
                <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} style={{ width: 18, height: 18 }} />
                Customer agreed to get WhatsApp confirmations and reminders
              </label>
            </>}
            <label className="wide" style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 500 }}>
              <input type="checkbox" checked={f.notify} onChange={(e) => setF({ ...f, notify: e.target.checked })} style={{ width: 18, height: 18 }} />
              Send the {reschedule ? 'new time' : 'confirmation'} on WhatsApp now
            </label>
          </div>
          <div className="ad-actions">
            <button type="button" className="ad-btn ghost" onClick={onClose}>Cancel</button>
            <button className="ad-btn amber" disabled={busy || !f.time}>{busy ? 'Saving…' : reschedule ? 'Move appointment' : 'Book'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export { localDate };
