'use client';

import { useState } from 'react';
import { daysLeft } from '@/lib/session';
import { Heading, type Ctx } from './Dashboard';
import { PLAN_INFO } from './data';
import { Avatar, C, Card, Icon, Label, btn, input } from './ui';

export default function Settings({ ctx, logout }: { ctx: Ctx; logout: () => void }) {
  const { s, save, toast, connectWhatsapp, connecting } = ctx;
  const [name, setName] = useState(s.name);
  const [phone, setPhone] = useState(s.phone || '');
  const [biz, setBiz] = useState(s.business);
  const [city, setCity] = useState(s.city || '');
  const [wa, setWa] = useState(s.whatsapp || '');
  const [invite, setInvite] = useState('');
  const [team, setTeam] = useState<string[]>([]);

  const saveProfile = () => {
    if (!name.trim() || !biz.trim()) { toast('Name and business name are needed.'); return; }
    const digits = wa.replace(/\D/g, '');
    if (digits && digits.length !== 10) { toast('Enter a 10-digit WhatsApp number.'); return; }
    save({ name: name.trim(), phone: phone.replace(/\D/g, ''), business: biz.trim(), city: city.trim() || null, whatsapp: digits || null, ...(digits !== (s.whatsapp || '') ? { whatsappConnected: false } : {}) }, 'Settings saved.');
  };
  const sendInvite = () => {
    if (!/^\S+@\S+\.\S+$/.test(invite.trim())) { toast('Enter a valid email address.'); return; }
    setTeam([...team, invite.trim()]);
    setInvite('');
    save({ teamInvited: true }, `Invite sent to ${invite.trim()}.`);
  };
  const left = daysLeft(s.trialEndsAt);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <Heading title="Settings" sub="Your profile, business, WhatsApp number, team and plan." right={<button type="button" onClick={saveProfile} style={btn('primary')}><Icon name="check" />Save changes</button>} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        <Card title="Your profile">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Avatar name={s.name} src={s.avatar} size={52} />
            <span style={{ fontSize: 13.5, color: C.mute }}>{s.viaGoogle ? 'Signed in with Google' : 'Signed in with email and password'}</span>
          </div>
          <Label text="Full name"><input value={name} onChange={(e) => setName(e.target.value)} style={input} /></Label>
          <Label text="Email"><input value={s.email} readOnly style={{ ...input, opacity: 0.7 }} /></Label>
          <Label text="Mobile number"><input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" placeholder="10-digit number" style={input} /></Label>
        </Card>

        <Card title="Business and WhatsApp">
          <Label text="Business name"><input value={biz} onChange={(e) => setBiz(e.target.value)} style={input} /></Label>
          <Label text="City"><input value={city} onChange={(e) => setCity(e.target.value)} style={input} /></Label>
          <Label text="WhatsApp business number">
            <span style={{ display: 'flex', gap: 8 }}><span style={{ ...input, width: 'auto', flex: 'none', color: C.mute }}>+91</span><input value={wa} onChange={(e) => setWa(e.target.value)} type="tel" placeholder="98xxx xxxxx" style={input} /></span>
          </Label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {s.whatsappConnected
              ? <span style={{ color: C.mint, fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}><Icon name="check" stroke={3} />Connected through Meta</span>
              : <><span style={{ color: C.saffron, fontWeight: 700, fontSize: 14 }}>Not connected yet</span><button type="button" onClick={connectWhatsapp} disabled={connecting} style={{ ...btn('soft'), padding: '8px 14px', fontSize: 13 }}><Icon name="wa" size={16} />{connecting ? 'Connecting…' : 'Connect'}</button></>}
          </div>
        </Card>

        <Card title="Team">
          <p style={{ margin: 0, fontSize: 14, color: C.mute }}>Team members get chats that Pia hands over, on their own phone or laptop.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={invite} onChange={(e) => setInvite(e.target.value)} type="email" placeholder="colleague@business.com" style={input} aria-label="Team member email" />
            <button type="button" onClick={sendInvite} style={btn('primary')}>Invite</button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}><Avatar name={s.name} src={s.avatar} size={30} />{s.name} <span style={{ color: C.dim, fontSize: 12.5 }}>Owner</span></span>
            {team.map((t) => <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}><Avatar name={t} size={30} />{t} <span style={{ color: C.saffron, fontSize: 12.5 }}>Invited</span></span>)}
          </div>
        </Card>

        <Card title="Plan">
          <p style={{ margin: 0, fontSize: 14, color: C.mute }}>Your free trial ends in <strong style={{ color: C.text }}>{left} {left === 1 ? 'day' : 'days'}</strong>. Pick the plan you want to continue on; you won't be charged until the trial ends.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {Object.entries(PLAN_INFO).map(([k, p]) => {
              const on = s.plan === k;
              return (
                <button key={k} type="button" onClick={() => save({ plan: k }, `${p.name} plan selected.`)} style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', fontFamily: 'inherit', color: C.text, cursor: 'pointer', borderRadius: 14, padding: '12px 14px', border: `1.5px solid ${on ? C.saffron : C.line}`, background: on ? 'rgba(245,165,36,0.1)' : 'transparent' }}>
                  <span style={{ width: 18, height: 18, borderRadius: '50%', border: `2px solid ${on ? C.saffron : C.line2}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on && <span style={{ width: 8, height: 8, borderRadius: '50%', background: C.saffron }} />}</span>
                  <span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 14.5 }}>{p.name}</strong><span style={{ fontSize: 12.5, color: C.dim }}>{p.replies}</span></span>
                  <strong>{p.price}<span style={{ fontSize: 12, color: C.dim, fontWeight: 600 }}>/mo</span></strong>
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      <div>
        <button type="button" onClick={logout} style={btn('ghost')}><Icon name="logout" size={16} />Log out</button>
      </div>
    </div>
  );
}
