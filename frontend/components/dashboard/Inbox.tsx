'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Heading, type Ctx } from './Dashboard';
import { Avatar, C, Chip, Icon, btn, input } from './ui';

const FILTERS = [['all', 'All'], ['human', 'Needs you'], ['booked', 'Booked'], ['lead', 'Leads']] as const;

function now() {
  return new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
}

export default function Inbox({ ctx }: { ctx: Ctx }) {
  const { convos, setConvos, openConvo, toast } = ctx;
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');
  const [active, setActive] = useState<string>(openConvo || convos.find((c) => c.status === 'human')?.id || convos[0]?.id);
  const [text, setText] = useState('');
  const [mobileThread, setMobileThread] = useState(!!openConvo);
  const end = useRef<HTMLDivElement>(null);

  const list = convos.filter((c) => filter === 'all' || c.status === filter);
  const c = convos.find((x) => x.id === active);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [active, c?.msgs.length]);

  const patch = (id: string, fn: (x: typeof convos[number]) => typeof convos[number]) => setConvos(convos.map((x) => (x.id === id ? fn(x) : x)));
  const open = (id: string) => { setActive(id); setMobileThread(true); patch(id, (x) => ({ ...x, unread: 0 })); };
  const human = c?.status === 'human';

  const takeOver = () => {
    if (!c) return;
    patch(c.id, (x) => ({ ...x, status: human ? 'pia' : 'human' }));
    toast(human ? 'Pia is replying again.' : 'You have taken over. Pia is paused for this chat.');
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!c || !text.trim()) return;
    patch(c.id, (x) => ({ ...x, time: now(), msgs: [...x.msgs, { from: 'you', text: text.trim(), time: now() }] }));
    setText('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <Heading title="Inbox" sub="Every WhatsApp chat in one place. Pia replies first; take over any chat with one tap." />
      <div className={`db-inbox${mobileThread ? ' thread-open' : ''}`} style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 22, overflow: 'hidden', minHeight: 560 }}>
        <div className="db-inbox-list" style={{ borderRight: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 6, padding: 14, flexWrap: 'wrap', borderBottom: `1px solid ${C.line}` }}>
            {FILTERS.map(([k, label]) => (
              <button key={k} type="button" onClick={() => setFilter(k)} style={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 700, borderRadius: 999, padding: '6px 12px', cursor: 'pointer', border: `1px solid ${filter === k ? C.saffron : C.line}`, background: filter === k ? C.saffron : 'transparent', color: filter === k ? '#0B1028' : C.soft }}>{label}</button>
            ))}
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {list.length === 0 && <p style={{ padding: 20, color: C.dim, fontSize: 14 }}>Nothing here right now.</p>}
            {list.map((x) => (
              <button key={x.id} type="button" onClick={() => open(x.id)} className="db-row" style={{ width: '100%', display: 'flex', gap: 12, alignItems: 'center', padding: '14px 16px', border: 'none', borderBottom: `1px solid ${C.line}`, background: x.id === active ? 'rgba(245,165,36,0.08)' : 'transparent', color: C.text, fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer', boxShadow: x.id === active ? `inset 3px 0 0 ${C.saffron}` : 'none' }}>
                <Avatar name={x.name} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><strong style={{ fontSize: 14 }}>{x.name}</strong><span style={{ fontSize: 11.5, color: C.dim, whiteSpace: 'nowrap' }}>{x.time}</span></span>
                  <span style={{ display: 'block', fontSize: 13, color: C.dim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: '3px 0 6px' }}>{x.msgs[x.msgs.length - 1].text}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Chip status={x.status} />{x.unread > 0 && <span style={{ background: C.mint, color: '#0B1028', fontSize: 11, fontWeight: 800, borderRadius: 999, padding: '1px 7px' }}>{x.unread}</span>}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="db-inbox-thread" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {c ? (<>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', borderBottom: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
              <button type="button" className="db-back" onClick={() => setMobileThread(false)} aria-label="Back to chats" style={{ background: 'none', border: 'none', color: C.text, cursor: 'pointer', padding: 4, transform: 'rotate(180deg)' }}><Icon name="arrow" /></button>
              <Avatar name={c.name} />
              <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: 'block', fontSize: 15 }}>{c.name}</strong><span style={{ fontSize: 12.5, color: C.dim }}>{c.phone}</span></span>
              <a href={`tel:${c.phone.replace(/\s/g, '')}`} style={{ ...btn('soft'), padding: '8px 12px' }} aria-label={`Call ${c.name}`}><Icon name="phone" size={16} /></a>
              <button type="button" onClick={takeOver} style={{ ...btn(human ? 'ghost' : 'primary'), padding: '9px 14px', fontSize: 13 }}>{human ? 'Hand back to Pia' : 'Take over'}</button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 10, background: 'radial-gradient(#141B3A 1px, transparent 1px)', backgroundSize: '22px 22px', maxHeight: 520 }}>
              {c.msgs.map((m, i) => {
                const mine = m.from !== 'customer';
                return (
                  <div key={i} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '78%', display: 'flex', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start', gap: 3 }}>
                    {mine && <span style={{ fontSize: 11, fontWeight: 700, color: m.from === 'pia' ? C.mint : C.saffron }}>{m.from === 'pia' ? 'Pia' : 'You'}</span>}
                    <div style={{ background: mine ? (m.from === 'pia' ? '#0E5E45' : '#7A4F0E') : '#1E2650', borderRadius: mine ? '16px 16px 4px 16px' : '16px 16px 16px 4px', padding: '10px 14px', fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.text}</div>
                    <span style={{ fontSize: 11, color: C.dim }}>{m.time}</span>
                  </div>
                );
              })}
              <div ref={end} />
            </div>
            <form onSubmit={send} style={{ display: 'flex', gap: 10, padding: 14, borderTop: `1px solid ${C.line}` }}>
              <input value={text} onChange={(e) => setText(e.target.value)} disabled={!human} placeholder={human ? `Reply to ${c.name.split(' ')[0]}…` : 'Pia is replying. Tap Take over to type.'} style={{ ...input, opacity: human ? 1 : 0.6 }} aria-label="Message" />
              <button type="submit" disabled={!human || !text.trim()} style={{ ...btn('primary'), opacity: human && text.trim() ? 1 : 0.5 }} aria-label="Send"><Icon name="send" size={16} /></button>
            </form>
          </>) : <p style={{ padding: 24, color: C.dim }}>Pick a chat to read it.</p>}
        </div>
      </div>
    </div>
  );
}
