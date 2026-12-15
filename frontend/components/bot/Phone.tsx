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
        <div key={i} className="wa-in" style={{ alignSelf: 'flex-end', maxWidth: '82%', background: '#D9FDD3', color: '#111B21', borderRadius: '10px 2px 10px 10px', padding: '7px 10px 5px', fontSize: 14, lineHeight: 1.4, boxShadow: '0 1px 0.5px rgba(11,20,26,.13)' }}>
          <WaText text={body} />
          <span style={{ display: 'block', textAlign: 'right', fontSize: 10.5, color: '#667781', marginTop: 2 }}>{time(item.at)} <span style={{ color: '#53BDEB' }}>✓✓</span></span>
        </div>
      );
    }
    const m = item.out as OutMessage;
    return (
      <div key={i} className="wa-out" style={{ alignSelf: 'flex-start', maxWidth: '86%', display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div style={{ background: '#FFFFFF', color: '#111B21', borderRadius: '2px 10px 10px 10px', padding: '7px 10px 5px', fontSize: 14, lineHeight: 1.45, boxShadow: '0 1px 0.5px rgba(11,20,26,.13)', overflowWrap: 'anywhere' }}>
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
      <div style={{ background: '#008069', color: '#fff', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px' }}>
        <span style={{ width: 38, height: 38, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', overflow: 'hidden' }}>{avatar}</span>
        <span style={{ minWidth: 0, lineHeight: 1.25 }}>
          <strong style={{ display: 'block', fontSize: 15.5 }}>{title}</strong>
          <span style={{ fontSize: 12, opacity: 0.85 }}>{typing ? 'typing…' : subtitle}</span>
        </span>
      </div>

      <div ref={scroller} className="wa-chat">
        <div style={{ alignSelf: 'center', background: '#FFEECD', color: '#54656F', fontSize: 11.5, borderRadius: 8, padding: '5px 10px', textAlign: 'center', maxWidth: '90%' }}>
          🔒 Messages are end-to-end encrypted. This is a demo; nothing is sent to real phones.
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
        <div style={{ display: 'flex', gap: 6, padding: '8px 10px 0', overflowX: 'auto', background: '#F0F2F5' }}>
          {quickReplies.map((q) => (
            <button key={q} type="button" onClick={() => onSend({ type: 'text', text: q })} style={{ flex: 'none', border: '1px solid #D1D7DB', background: '#fff', color: '#111B21', borderRadius: 999, padding: '5px 11px', fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit' }}>{q}</button>
          ))}
        </div>
      )}

      <form onSubmit={submit} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 10, background: '#F0F2F5' }}>
        {allowLocation && (
          <button type="button" title="Share location" aria-label="Share location"
            onClick={() => onSend({ type: 'location', lat: 20.4625, lng: 85.8828, name: 'Near Badambadi Bus Stand', address: 'Link Road, Cuttack, Odisha' })}
            style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', padding: 4 }}>📍</button>
        )}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label="Type a message"
          style={{ flex: 1, minWidth: 0, border: 'none', borderRadius: 999, padding: '11px 16px', fontSize: 14.5, fontFamily: 'inherit', outline: 'none', background: '#fff', color: '#111B21' }} />
        <button type="submit" aria-label="Send" style={{ width: 42, height: 42, flex: 'none', borderRadius: '50%', border: 'none', background: '#00A884', color: '#fff', fontSize: 17, cursor: 'pointer' }}>➤</button>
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
