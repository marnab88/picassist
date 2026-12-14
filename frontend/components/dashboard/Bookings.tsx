'use client';

import { useState } from 'react';
import { Heading, type Ctx } from './Dashboard';
import { Avatar, C, Card, Chip, btn } from './ui';

const DAYS = ['Today', 'Tomorrow', 'Yesterday', 'All'] as const;

export default function Bookings({ ctx }: { ctx: Ctx }) {
  const { bookings, setBookings, toast } = ctx;
  const [day, setDay] = useState<(typeof DAYS)[number]>('Today');
  const list = bookings.filter((b) => day === 'All' || b.day === day);
  const set = (id: string, status: (typeof bookings)[number]['status'], msg: string) => {
    setBookings(bookings.map((b) => (b.id === id ? { ...b, status } : b)));
    toast(msg);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <Heading title="Bookings" sub="Appointments Pia booked on WhatsApp, with automatic reminders." />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14 }}>
        {[['Today', bookings.filter((b) => b.day === 'Today').length, C.saffron], ['Tomorrow', bookings.filter((b) => b.day === 'Tomorrow').length, C.blue], ['Awaiting payment', bookings.filter((b) => b.status === 'pending').length, C.red], ['No-shows this month', 1, C.mint]].map(([l, n, col]) => (
          <div key={l as string} style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 18, padding: 16 }}>
            <span style={{ fontSize: 13, color: C.mute }}>{l}</span>
            <strong style={{ display: 'block', fontSize: 26, color: col as string }}>{n}</strong>
          </div>
        ))}
      </div>
      <Card
        title="Appointments"
        action={<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{DAYS.map((d) => (
          <button key={d} type="button" onClick={() => setDay(d)} style={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 700, borderRadius: 999, padding: '6px 12px', cursor: 'pointer', border: `1px solid ${day === d ? C.saffron : C.line}`, background: day === d ? C.saffron : 'transparent', color: day === d ? '#0B1028' : C.soft }}>{d}</button>
        ))}</div>}
      >
        {list.length === 0 && <p style={{ margin: 0, color: C.dim }}>No bookings for this day yet.</p>}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {list.map((b) => (
            <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 4px', borderBottom: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
              <span style={{ width: 92, flex: 'none' }}><strong style={{ display: 'block', fontSize: 15 }}>{b.time}</strong><span style={{ fontSize: 12.5, color: C.dim }}>{b.day}</span></span>
              <Avatar name={b.name} size={34} />
              <span style={{ flex: '1 1 160px', minWidth: 0 }}><strong style={{ display: 'block', fontSize: 14 }}>{b.name}</strong><span style={{ fontSize: 13, color: C.dim }}>{b.service} · {b.phone}</span></span>
              <Chip status={b.status} />
              <span style={{ display: 'flex', gap: 8 }}>
                {b.status === 'confirmed' && <button type="button" onClick={() => set(b.id, 'reminded', `Reminder sent to ${b.name} on WhatsApp.`)} style={{ ...btn('soft'), padding: '7px 12px', fontSize: 12.5 }}>Send reminder</button>}
                {b.status === 'pending' && <button type="button" onClick={() => set(b.id, 'confirmed', `Payment link sent again to ${b.name}.`)} style={{ ...btn('soft'), padding: '7px 12px', fontSize: 12.5 }}>Resend payment link</button>}
                {b.status !== 'completed' && <button type="button" onClick={() => set(b.id, 'completed', `Marked done. Pia will ask ${b.name.split(' ')[0]} for a Google review.`)} style={{ ...btn('ghost'), padding: '7px 12px', fontSize: 12.5 }}>Mark done</button>}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
