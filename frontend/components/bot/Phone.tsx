'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { InMessage, OutMessage } from '@/lib/bot/types';
import type { ThreadItem } from '@/lib/bot/store';

/** WhatsApp's own markup: *bold*, _italic_, ~strike~ and links. */
export function WaText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, i) => (
        <span key={i}>
          {format(line)}
          {i < lines.length - 1 && <br />}
        </span>
      ))}
    </>
  );
}

function format(line: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/\S+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(line))) {
    if (m.index > last) parts.push(line.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('http')) parts.push(<a key={k++} href={t} target="_blank" rel="noopener noreferrer" style={{ color: '#027EB5', wordBreak: 'break-all' }}>{t}</a>);
    else if (t[0] === '*') parts.push(<strong key={k++}>{t.slice(1, -1)}</strong>);
    else if (t[0] === '_') parts.push(<em key={k++}>{t.slice(1, -1)}</em>);
    else parts.push(<s key={k++}>{t.slice(1, -1)}</s>);
    last = m.index + t.length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
}

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).toLowerCase();

type Props = {
  title: string;
  subtitle: string;
  avatar: ReactNode;
  thread: ThreadItem[];
  typing: boolean;
  onSend: (msg: InMessage, title?: string) => void;
  placeholder?: string;
  quickReplies?: string[];
  allowLocation?: boolean;
};

/** A phone showing one WhatsApp chat with the business. Bubbles on the right are what this phone's person sent. */
export default function Phone({ title, subtitle, avatar, thread, typing, onSend, placeholder = 'Message', quickReplies = [], allowLocation }: Props) {
  const [text, setText] = useState('');
  const [sheet, setSheet] = useState<{ title: string; rows: { id: string; title: string; description?: string }[] } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [clock, setClock] = useState('9:41');
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: false }));
    tick();
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread.length, typing]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend({ type: 'text', text: text.trim() });
    setText('');
  };

  const bubble = (item: ThreadItem, i: number) => {
    if (item.dir === 'in' && item.in) {
      const m = item.in;
      const body = m.type === 'text' ? m.text : m.type === 'button' ? (item.inTitle || m.title || m.id) : `📍 ${m.address || 'Location shared'}`;
      return (
        <div key={i} className="wa-in" style={{ alignSelf: 'flex-end', maxWidth: '82%', background: '#D9FDD3', color: '#111B21', borderRadius: '10px 2px 10px 10px', padding: '6px 9px 4px', fontSize: 13, lineHeight: 1.4, boxShadow: '0 1px 0.5px rgba(11,20,26,.13)' }}>
          <WaText text={body} />
          <span style={{ display: 'block', textAlign: 'right', fontSize: 10.5, color: '#667781', marginTop: 2 }}>{time(item.at)} <span style={{ color: '#53BDEB' }}>✓✓</span></span>
        </div>
      );
    }
    const m = item.out as OutMessage;
    return (
      <div key={i} className="wa-out" style={{ alignSelf: 'flex-start', maxWidth: '86%', display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div style={{ background: '#FFFFFF', color: '#111B21', borderRadius: '2px 10px 10px 10px', padding: '6px 9px 4px', fontSize: 13, lineHeight: 1.42, boxShadow: '0 1px 0.5px rgba(11,20,26,.13)', overflowWrap: 'anywhere' }}>
          <WaText text={m.text} />
          {'footer' in m && m.footer && <span style={{ display: 'block', fontSize: 12, color: '#667781', marginTop: 4 }}>{m.footer}</span>}
          <span style={{ display: 'block', textAlign: 'right', fontSize: 10.5, color: '#667781', marginTop: 2 }}>{time(item.at)}</span>
        </div>
        {m.type === 'buttons' && m.buttons.map((b) => (
          <button key={b.id} type="button" onClick={() => onSend({ type: 'button', id: b.id, title: b.title }, b.title)} className="wa-btn">
            ↩ {b.title}
          </button>
        ))}
        {m.type === 'list' && (
          <button type="button" onClick={() => setSheet({ title: m.button, rows: m.rows })} className="wa-btn">☰ {m.button}</button>
        )}
      </div>
    );
  };

  return (
    <div className="wa-phone">
      <div className="wa-island" aria-hidden="true" />
      <div className="wa-status" aria-hidden="true">
        <span>{clock}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <svg width="16" height="11" viewBox="0 0 16 11"><rect x="0" y="7" width="3" height="4" rx="1" fill="currentColor" /><rect x="4.3" y="5" width="3" height="6" rx="1" fill="currentColor" /><rect x="8.6" y="2.5" width="3" height="8.5" rx="1" fill="currentColor" /><rect x="12.9" y="0" width="3" height="11" rx="1" fill="currentColor" /></svg>
          <svg width="15" height="11" viewBox="0 0 15 11"><path d="M7.5 2.2c2.2 0 4.2.9 5.7 2.3l1.2-1.3A9.7 9.7 0 0 0 7.5.4 9.7 9.7 0 0 0 .6 3.2l1.2 1.3a8 8 0 0 1 5.7-2.3Zm0 3.5c1.2 0 2.3.5 3.2 1.2l1.2-1.3a6.3 6.3 0 0 0-8.8 0l1.2 1.3c.9-.7 2-1.2 3.2-1.2Zm0 3.4a1.6 1.6 0 1 0 0 1.9 1.6 1.6 0 0 0 0-1.9Z" fill="currentColor" /></svg>
          <svg width="24" height="11" viewBox="0 0 24 11"><rect x="0.5" y="0.5" width="20" height="10" rx="3" fill="none" stroke="currentColor" opacity="0.5" /><rect x="2" y="2" width="14" height="7" rx="1.6" fill="currentColor" /><rect x="21.5" y="3.5" width="1.6" height="4" rx="0.8" fill="currentColor" opacity="0.5" /></svg>
        </span>
      </div>
      <div style={{ background: '#008069', color: '#fff', display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px 9px 6px' }}>
        <span aria-hidden="true" style={{ fontSize: 20, lineHeight: 1, opacity: 0.9, padding: '0 2px' }}>‹</span>
        <span style={{ width: 34, height: 34, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', overflow: 'hidden' }}>{avatar}</span>
        <span style={{ minWidth: 0, flex: 1, lineHeight: 1.2 }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 14.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {title}
            <svg width="13" height="13" viewBox="0 0 24 24" aria-label="Verified business"><path d="M12 1.5l2.6 2 3.2-.3 1 3.1 2.8 1.6-.9 3.1.9 3.1-2.8 1.6-1 3.1-3.2-.3-2.6 2-2.6-2-3.2.3-1-3.1-2.8-1.6.9-3.1-.9-3.1 2.8-1.6 1-3.1 3.2.3z" fill="#25D366" /><path d="M8 12.3l2.6 2.6L16.2 9" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </strong>
          <span style={{ fontSize: 11.5, opacity: 0.85 }}>{typing ? 'typing…' : subtitle}</span>
        </span>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style={{ opacity: 0.9 }}><path d="M3 7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 10l5-3v10l-5-3z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" /></svg>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style={{ opacity: 0.9, marginLeft: 6 }}><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" fill="none" stroke="#fff" strokeWidth="1.8" /></svg>
      </div>

      <div ref={scroller} className="wa-chat">
        <div style={{ alignSelf: 'center', background: '#FFEECD', color: '#54656F', fontSize: 11.5, borderRadius: 8, padding: '5px 10px', textAlign: 'center', maxWidth: '90%' }}>
          🔒 Demo chat. Nothing is sent to real phones.
        </div>
        {thread.length === 0 && (
          <div style={{ alignSelf: 'center', color: '#54656F', fontSize: 13, background: 'rgba(255,255,255,.8)', borderRadius: 8, padding: '8px 12px', textAlign: 'center' }}>
            Say <strong>Hi</strong> to start
          </div>
        )}
        {thread.map(bubble)}
        {typing && (
          <div style={{ alignSelf: 'flex-start', background: '#fff', borderRadius: 10, padding: '10px 14px', display: 'flex', gap: 4 }} aria-label="Typing">
            <span className="wa-dot" /><span className="wa-dot" style={{ animationDelay: '.15s' }} /><span className="wa-dot" style={{ animationDelay: '.3s' }} />
          </div>
        )}
      </div>

      {quickReplies.length > 0 && (
        <div className="wa-quick" style={{ display: 'flex', gap: 5, padding: '7px 8px 0', overflowX: 'auto', background: '#F0F2F5' }}>
          {quickReplies.map((q) => (
            <button key={q} type="button" onClick={() => onSend({ type: 'text', text: q })} style={{ flex: 'none', border: '1px solid #D1D7DB', background: '#fff', color: '#111B21', borderRadius: 999, padding: '4px 10px', fontSize: 11.5, cursor: 'pointer', fontFamily: 'inherit' }}>{q}</button>
          ))}
        </div>
      )}

      <form onSubmit={submit} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 8px 14px', background: '#F0F2F5' }}>
        {allowLocation && (
          <button type="button" title="Share location" aria-label="Share location"
            onClick={() => onSend({ type: 'location', lat: 20.4625, lng: 85.8828, name: 'Near Badambadi Bus Stand', address: 'Link Road, Cuttack, Odisha' })}
            style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', padding: 4 }}>📍</button>
        )}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label="Type a message"
          style={{ flex: 1, minWidth: 0, border: 'none', borderRadius: 999, padding: '9px 14px', fontSize: 13.5, fontFamily: 'inherit', outline: 'none', background: '#fff', color: '#111B21' }} />
        <button type="submit" aria-label="Send" style={{ width: 38, height: 38, flex: 'none', borderRadius: '50%', border: 'none', background: '#00A884', color: '#fff', fontSize: 15, cursor: 'pointer' }}>➤</button>
      </form>

      {sheet && (
        <div onClick={() => setSheet(null)} style={{ position: 'absolute', inset: 0, background: 'rgba(11,20,26,.45)', display: 'flex', alignItems: 'flex-end', zIndex: 5 }}>
          <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={sheet.title} style={{ width: '100%', background: '#fff', borderRadius: '16px 16px 0 0', padding: '14px 0 8px', maxHeight: '75%', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', padding: '0 16px 10px', borderBottom: '1px solid #E9EDEF' }}>
              <button type="button" onClick={() => setSheet(null)} aria-label="Close" style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: '#54656F' }}>✕</button>
              <strong style={{ flex: 1, textAlign: 'center', color: '#111B21', fontSize: 15 }}>{sheet.title}</strong>
              <span style={{ width: 24 }} />
            </div>
            {sheet.rows.map((r) => (
              <button key={r.id} type="button" onClick={() => { setSheet(null); onSend({ type: 'button', id: r.id, title: r.title }, r.title); }}
                style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', background: 'none', border: 'none', borderBottom: '1px solid #F0F2F5', padding: '12px 18px', cursor: 'pointer', fontFamily: 'inherit' }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, color: '#111B21' }}>{r.title}</span>
                  {r.description && <span style={{ display: 'block', fontSize: 13, color: '#667781', marginTop: 2 }}>{r.description}</span>}
                </span>
                <span style={{ width: 18, height: 18, borderRadius: '50%', border: '2px solid #8696A0', flex: 'none' }} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
