'use client';

import Pia from '../Pia';
import { Heading, type Ctx } from './Dashboard';
import { Avatar, C, Card, Chip, Icon, btn } from './ui';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Overview({ ctx }: { ctx: Ctx }) {
  const { s, go, convos, bookings, leads, week, connectWhatsapp, connecting, save } = ctx;
  const first = s.name.split(' ')[0];
  const connected = !!s.whatsappConnected;
  const taught = !!(s.website || (s.faqs && s.faqs.length));
  const waLink = s.whatsapp ? `https://wa.me/91${s.whatsapp}?text=${encodeURIComponent('Hi! What are your timings?')}` : '';

  const steps = [
    { done: true, title: 'Create your account', sub: 'Your 14-day free trial is running.' },
    { done: connected, title: 'Connect your WhatsApp number', sub: s.whatsapp ? `+91 ${s.whatsapp} through Meta.` : 'Add the number your customers message.', action: connecting ? 'Connecting…' : 'Connect', run: connectWhatsapp },
    { done: taught, title: 'Teach Pia about your business', sub: 'Your website, prices, timings and FAQs.', action: 'Teach Pia', run: () => go('teach') },
    { done: !!s.tested, title: 'Send Pia a test message', sub: 'Message your number from another phone.', action: 'Send test', run: () => { if (waLink) window.open(waLink, '_blank', 'noopener'); save({ tested: true }, 'Test message opened in WhatsApp.'); } },
    { done: !!s.teamInvited, title: 'Invite your team', sub: 'So they can reply when Pia hands over.', action: 'Invite', run: () => go('settings') },
  ];
  const doneCount = steps.filter((x) => x.done).length;

  const today = bookings.filter((b) => b.day === 'Today');
  const total = week.reduce((a, b) => a + b, 0);
  const max = Math.max(...week);
  const dayIdx = new Date().getDay();
  const labels = week.map((_, i) => DAYS[(dayIdx - (week.length - 1 - i) + 7) % 7]);

  const stats = [
    { icon: 'inbox', label: 'Chats handled this week', value: String(total), delta: '+18% vs last week', col: C.mint },
    { icon: 'calendar', label: 'Bookings by Pia', value: String(bookings.length + 19), delta: `${today.length} today`, col: C.blue },
    { icon: 'users', label: 'New leads', value: String(leads.length + 8), delta: `${leads.filter((l) => l.status === 'new').length} waiting for a call`, col: C.saffron },
    { icon: 'bolt', label: 'Average reply time', value: '4 sec', delta: '24x7, including nights', col: '#C084FC' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <Heading
        title={`${greeting()}, ${first}`}
        sub={`Here's what Pia did for ${s.business} this week.`}
        right={<button type="button" onClick={() => go('inbox')} style={btn('primary')}><Icon name="inbox" />Open inbox</button>}
      />

      {!connected && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', background: 'rgba(245,165,36,0.1)', border: '1px solid rgba(245,165,36,0.45)', borderRadius: 16, padding: '14px 18px', fontSize: 14, color: C.soft }}>
          <Icon name="spark" color={C.saffron} />
          <span style={{ flex: '1 1 260px' }}>You're looking at <strong style={{ color: C.text }}>sample data</strong> for a {s.industry === 'other' ? 'business' : s.industry.replace('_', ' ')} like yours. Real chats, bookings and leads appear here once your WhatsApp number is connected.</span>
          <button type="button" onClick={connectWhatsapp} disabled={connecting} style={{ ...btn('primary'), padding: '9px 16px' }}><Icon name="wa" />{connecting ? 'Connecting…' : 'Connect WhatsApp'}</button>
        </div>
      )}

      {doneCount < steps.length && (
        <Card title={<>Get Pia ready <span style={{ color: C.dim, fontWeight: 600, fontSize: 14 }}>· {doneCount} of {steps.length} done</span></>}>
          <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${(doneCount / steps.length) * 100}%`, background: C.mint, transition: 'width .5s' }} /></div>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
            <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 420px', minWidth: 0 }}>
              {steps.map((x) => (
                <li key={x.title} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 4px', borderBottom: `1px solid ${C.line}` }}>
                  <span style={{ width: 28, height: 28, flex: 'none', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: x.done ? C.mint : 'transparent', border: `1.5px solid ${x.done ? C.mint : C.line2}` }}>{x.done && <Icon name="check" size={15} color="#0B1028" stroke={3} />}</span>
                  <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: 'block', fontSize: 14.5, color: x.done ? C.mute : C.text, textDecoration: x.done ? 'line-through' : 'none' }}>{x.title}</strong><span style={{ fontSize: 13, color: C.dim }}>{x.sub}</span></span>
                  {!x.done && x.action && <button type="button" onClick={x.run} style={{ ...btn('soft'), padding: '8px 14px', fontSize: 13 }}>{x.action}</button>}
                </li>
              ))}
            </ol>
            <div className="db-hide-sm su-float" style={{ flex: 'none', margin: '0 auto' }}><Pia mood={doneCount >= 3 ? 'booked' : 'wave'} size={150} /></div>
          </div>
        </Card>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }}>
        {stats.map((x) => (
          <div key={x.label} style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 20, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span style={{ width: 38, height: 38, borderRadius: 12, background: `${x.col}22`, color: x.col, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={x.icon} /></span>
            <span style={{ fontSize: 13, color: C.mute }}>{x.label}</span>
            <strong style={{ fontSize: 28, letterSpacing: '-0.03em' }}>{x.value}</strong>
            <span style={{ fontSize: 12.5, color: x.col, fontWeight: 700 }}>{x.delta}</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        <Card title="Chats in the last 7 days" action={<span style={{ fontSize: 13, color: C.dim }}>{total} total</span>}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 170, paddingTop: 10 }}>
            {week.map((n, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
                <span style={{ fontSize: 12, color: C.mute, fontWeight: 700 }}>{n}</span>
                <div title={`${n} chats`} style={{ width: '100%', maxWidth: 40, height: `${(n / max) * 100}%`, minHeight: 6, borderRadius: '10px 10px 4px 4px', background: i === week.length - 1 ? C.saffron : 'linear-gradient(180deg, #34D399, #0E9F6E)' }} />
                <span style={{ fontSize: 12, color: C.dim }}>{i === week.length - 1 ? 'Today' : labels[i]}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="What Pia saved you this week">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {[['6.5 hrs', 'of replying to messages'], ['38%', 'of chats came after closing time'], ['₹24,600', 'in bookings Pia confirmed'], ['11', 'Google reviews requested']].map(([v, l]) => (
              <div key={l} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 14, padding: 14 }}>
                <strong style={{ display: 'block', fontSize: 22, letterSpacing: '-0.02em' }}>{v}</strong>
                <span style={{ fontSize: 13, color: C.mute }}>{l}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        <Card title="Latest conversations" action={<button type="button" onClick={() => go('inbox')} style={{ background: 'none', border: 'none', color: C.saffron, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer' }}>View all</button>}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {convos.slice(0, 4).map((c) => (
              <button key={c.id} type="button" onClick={() => go('inbox', c.id)} className="db-row" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 6px', background: 'none', border: 'none', borderBottom: `1px solid ${C.line}`, color: C.text, fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
                <Avatar name={c.name} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ display: 'block', fontSize: 14 }}>{c.name}</strong>
                  <span style={{ display: 'block', fontSize: 13, color: C.dim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.msgs[c.msgs.length - 1].text}</span>
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}><span style={{ fontSize: 12, color: C.dim }}>{c.time}</span><Chip status={c.status} /></span>
              </button>
            ))}
          </div>
        </Card>
        <Card title="Today's bookings" action={<button type="button" onClick={() => go('bookings')} style={{ background: 'none', border: 'none', color: C.saffron, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer' }}>View all</button>}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {today.map((b) => (
              <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 6px', borderBottom: `1px solid ${C.line}` }}>
                <span style={{ width: 70, flex: 'none', fontWeight: 800, fontSize: 14 }}>{b.time}</span>
                <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: 'block', fontSize: 14 }}>{b.name}</strong><span style={{ fontSize: 13, color: C.dim }}>{b.service}</span></span>
                <Chip status={b.status} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
