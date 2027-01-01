'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import Pia, { type Mood } from '../Pia';
import RichText from './RichText';
import { CONTACT, STARTER_QUESTIONS } from '@/lib/pia/kb';
import { localAnswer, type PiaReply } from '@/lib/pia/engine';
import { postJson } from '@/lib/api';

type Card = 'lead' | 'handoff' | 'lead-done' | null;
type Msg = { id: number; from: 'pia' | 'user'; text: string; chips?: string[]; card?: Card };
type Saved = { msgs: Msg[]; leadDone: boolean; leadAsked: number; answers: number; name: string };

const STORE = 'picassist_pia_v1';
const YES_CONTACT = 'Yes, contact me';
const NOT_NOW = 'Not now';
const LEAVE_NUMBER = 'Leave my number';

/** Is the PicAssist team offline right now? (Indian time, 8 pm to 9 am, and Sundays) */
function teamOffline(): boolean {
  const now = new Date(Date.now() + (5.5 * 60 + new Date().getTimezoneOffset()) * 60000);
  const h = now.getHours();
  return now.getDay() === 0 || h < 9 || h >= 20;
}

const waLink = (text: string) => `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(text)}`;

/** The website chat. Not shown inside the dashboard. */
export default function PiaWidget() {
  const path = usePathname();
  if (path?.startsWith('/dashboard') || path?.startsWith('/owner') || path?.startsWith('/demo/') || path?.startsWith('/superadmin') || path === '/app' || path?.startsWith('/app/')) return null;
  return <PiaWidgetInner />;
}

function PiaWidgetInner() {
  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState('');
  const [leadDone, setLeadDone] = useState(false);
  const [leadAsked, setLeadAsked] = useState(0);
  const [answers, setAnswers] = useState(0);
  const [name, setName] = useState('');
  const [celebrate, setCelebrate] = useState(false);
  const [offline, setOffline] = useState(false);
  const [lead, setLead] = useState({ name: '', business: '', phone: '', email: '', consent: true });
  const [leadErr, setLeadErr] = useState('');
  const [leadBusy, setLeadBusy] = useState(false);
  const nextId = useRef(1);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  // Restore the chat for this browser tab, and greet first-time visitors.
  useEffect(() => {
    setOffline(teamOffline());
    let restored = false;
    try {
      const raw = sessionStorage.getItem(STORE);
      if (raw) {
        const s: Saved = JSON.parse(raw);
        if (Array.isArray(s.msgs) && s.msgs.length) {
          setMsgs(s.msgs);
          setLeadDone(!!s.leadDone);
          setLeadAsked(s.leadAsked || 0);
          setAnswers(s.answers || 0);
          setName(s.name || '');
          nextId.current = Math.max(...s.msgs.map((m) => m.id)) + 1;
          restored = true;
        }
      }
    } catch { /* storage unavailable */ }
    if (!restored) later(() => setTeaser(true), 2500);
    fetch('/api/pia').catch(() => undefined); // wake the server so the first reply is quick
    return () => timers.current.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      if (msgs.length) sessionStorage.setItem(STORE, JSON.stringify({ msgs, leadDone, leadAsked, answers, name } satisfies Saved));
    } catch { /* storage unavailable */ }
  }, [msgs, leadDone, leadAsked, answers, name]);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [msgs, typing, open]);

  const add = (m: Omit<Msg, 'id'>) => setMsgs((list) => [...list, { ...m, id: nextId.current++ }]);
  /** Pia "types" for a moment before her message appears. */
  const piaSays = (text: string, extra: Partial<Msg> = {}, delay = 700) => {
    setTyping(true);
    later(() => {
      setTyping(false);
      add({ from: 'pia', text, ...extra });
    }, delay);
  };

  const greet = () => {
    piaSays("Hi there, welcome to PicAssist! I'm **Pia**, your guide here.", {}, 500);
    later(
      () =>
        piaSays(
          `PicAssist puts an AI receptionist like me on a business's own WhatsApp, answering customers **24x7**, booking appointments, sending reminders and collecting payments.${offline ? "\n\nOur team is offline right now, but I'm here to help." : ''}\n\nWhat would you like to know?`,
          { chips: STARTER_QUESTIONS },
          1100,
        ),
      700,
    );
  };

  const openChat = (firstQuestion?: string) => {
    setOpen(true);
    setTeaser(false);
    if (!msgs.length) {
      if (firstQuestion) {
        add({ from: 'pia', text: "Hi there, welcome to PicAssist! I'm **Pia**, your guide here." });
        later(() => send(firstQuestion), 300);
      } else greet();
    }
    later(() => inputRef.current?.focus(), 400);
  };

  const showLeadCard = (prefill: Partial<typeof lead> = {}) => {
    setLead((l) => ({ ...l, ...prefill }));
    setLeadErr('');
    piaSays('Please share a few details and our team will reach you on WhatsApp:', { card: 'lead' }, 600);
  };

  const startHandoff = () => {
    piaSays("Of course. I'm connecting you with our customer care team. Please wait a moment...", {}, 500);
    later(
      () =>
        piaSays(
          offline
            ? "Our team is offline right now (they're back at 9 am). Tap below to message them on WhatsApp, or leave your number and they'll call you first thing."
            : 'Our team replies fastest on WhatsApp. Tap below to continue with them there, or leave your number and they’ll call you back.',
          { card: 'handoff', chips: [LEAVE_NUMBER] },
          1600,
        ),
      900,
    );
  };

  const lastQuestion = () => [...msgs].reverse().find((m) => m.from === 'user')?.text || '';

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || typing) return;
    setInput('');
    add({ from: 'user', text });

    if (text === YES_CONTACT || text === LEAVE_NUMBER) return showLeadCard();
    if (text === NOT_NOW) return piaSays('No problem at all! Feel free to ask me anything else about PicAssist.', { chips: ['What features do I get?', 'Which businesses is it for?', 'Start a free trial'] });

    const history = [...msgs.filter((m) => m.text).map((m) => ({ role: m.from === 'pia' ? 'assistant' : 'user', content: m.text })), { role: 'user', content: text }];
    setTyping(true);
    const started = Date.now();
    let r: PiaReply;
    // Ask the server (which can use an AI model); if it is slow or down, answer from the built-in knowledge base.
    const ctrl = new AbortController();
    const cut = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch('/api/pia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history }), signal: ctrl.signal });
      if (!res.ok) throw new Error(String(res.status));
      r = await res.json();
      if (!r || typeof r.reply !== 'string') throw new Error('bad reply');
    } catch {
      r = localAnswer(text, lastQuestion());
    } finally {
      clearTimeout(cut);
    }
    const wait = Math.max(0, 650 - (Date.now() - started));
    later(() => {
      setTyping(false);
      if (r.intent === 'human' || r.handoff) {
        startHandoff();
        return;
      }
      if (r.intent === 'contact_info') {
        const phone = (text.replace(/[\s-]/g, '').match(/[6-9]\d{9}/) || [''])[0];
        const email = (text.match(/\S+@\S+\.\S+/) || [''])[0];
        add({ from: 'pia', text: r.reply });
        showLeadCard({ phone, email });
        return;
      }
      add({ from: 'pia', text: r.reply, chips: r.suggestions });
      if (r.intent === 'question' && r.confident) {
        const n = answers + 1;
        setAnswers(n);
        if (!leadDone && leadAsked < 2 && ((r.buying && n >= 1) || n === 4)) {
          setLeadAsked(leadAsked + 1);
          later(() => piaSays(r.buying ? 'Would you like our team to help you get started? I can take your WhatsApp number and they’ll reach out.' : 'By the way, would you like a quick personal demo? Our team can WhatsApp you.', { chips: [YES_CONTACT, NOT_NOW] }, 900), 400);
        }
      }
    }, wait);
  }

  const submitLead = async (e: FormEvent) => {
    e.preventDefault();
    const phone = lead.phone.replace(/\D/g, '').slice(-10);
    if (!lead.name.trim()) return setLeadErr('Please tell me your name.');
    if (!/^[6-9]\d{9}$/.test(phone)) return setLeadErr('Please enter a 10-digit mobile number.');
    if (lead.email && !/^\S+@\S+\.\S+$/.test(lead.email)) return setLeadErr('That email doesn’t look right.');
    if (!lead.consent) return setLeadErr('Please allow us to contact you.');
    setLeadBusy(true);
    const transcript = msgs.filter((m) => m.from === 'user').map((m) => `- ${m.text}`).slice(-6).join('\n');
    const res = await postJson('/enquiries', {
      name: lead.name.trim(),
      business_name: lead.business.trim() || 'Not given (website chat)',
      whatsapp: '+91' + phone,
      email: lead.email.trim() || null,
      business_type: 'other',
      message: `Lead from Pia website chat.\nVisitor asked:\n${transcript}`,
      consent: true,
    });
    setLeadBusy(false);
    if (!res.ok) return setLeadErr(res.error);
    const first = lead.name.trim().split(' ')[0];
    setName(first);
    setLeadDone(true);
    setMsgs((list) => list.map((m) => (m.card === 'lead' ? { ...m, card: null, text: 'Details shared with the PicAssist team.' } : m)));
    setCelebrate(true);
    later(() => setCelebrate(false), 5000);
    piaSays(`Thank you, **${first}**! Our team will message you on WhatsApp at +91 ${phone.slice(0, 5)} ${phone.slice(5)} shortly. Meanwhile, I'm happy to answer anything else.`, { card: 'lead-done', chips: ['Start a free trial', 'What features do I get?'] }, 600);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') setOpen(false);
  };

  const mood: Mood = typing ? 'thinking' : celebrate ? 'booked' : offline ? 'night' : 'wave';
  const lastPia = [...msgs].reverse().find((m) => m.from === 'pia');
  const handoffText = `Hi PicAssist team! I was chatting with Pia on your website${name ? ` (my name is ${name})` : ''}. My question: ${lastQuestion() || 'I would like to know more about PicAssist.'}`;

  return (
    <div onKeyDown={onKey}>
      {teaser && !open ? (
        <div className="pia-teaser" role="status">
          <button type="button" aria-label="Close message" onClick={() => setTeaser(false)} className="pia-x">×</button>
          <p style={{ margin: '0 0 4px', fontWeight: 800, fontSize: 15 }}>Hi, I'm Pia!</p>
          <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.5, color: '#4B5170' }}>Want a quick tour of how PicAssist answers your customers 24x7?</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="pia-chip pia-chip-dark" onClick={() => openChat('What is PicAssist?')}>Yes, show me</button>
            <button type="button" className="pia-chip" onClick={() => openChat()}>Ask a question</button>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        className={`pia-launcher${open ? ' is-open' : ''}`}
        onClick={() => (open ? setOpen(false) : openChat())}
        aria-label={open ? 'Close chat with Pia' : 'Chat with Pia, the PicAssist assistant'}
        aria-expanded={open}
      >
        <span className="pia-ring" />
        <span className="pa-float" style={{ display: 'block' }}>
          <Pia mood={open ? 'wave' : offline ? 'night' : 'wave'} size={78} />
        </span>
        {!open && !msgs.length ? <span className="pia-badge">1</span> : null}
      </button>

      {open ? (
        <div className="pia-panel" role="dialog" aria-label="Chat with Pia">
          <div style={{ background: '#0B1028', color: '#FFFFFF', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 52, height: 52, flex: 'none', borderRadius: 16, background: '#141B3A', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              <Pia mood={mood} size={50} />
            </span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <strong style={{ fontSize: 16 }}>Pia</strong>
              <span style={{ fontSize: 12.5, color: '#B8BDD9', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#34D399' }} />
                {typing ? 'typing…' : 'PicAssist assistant · online'}
              </span>
            </span>
            <button type="button" className="pia-icon" onClick={() => { if (!typing) { add({ from: 'user', text: 'Talk to the team' }); startHandoff(); } }} aria-label="Talk to the team" title="Talk to the team">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F5A524" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="14" width="4" height="6" rx="2" /><rect x="17" y="14" width="4" height="6" rx="2" /></svg>
            </button>
            <button type="button" className="pia-icon" onClick={() => setOpen(false)} aria-label="Minimise chat" title="Minimise">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
          </div>

          <div ref={bodyRef} className="pia-body" aria-live="polite">
            {msgs.map((m, i) => {
              const prev = msgs[i - 1];
              const showAvatar = m.from === 'pia' && (!prev || prev.from !== 'pia');
              return (
                <div key={m.id} className="pa-msg" style={{ display: 'flex', flexDirection: 'column', alignItems: m.from === 'user' ? 'flex-end' : 'flex-start', gap: 8 }}>
                  {m.text ? (
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, maxWidth: '100%' }}>
                      {m.from === 'pia' ? <span style={{ width: 30, flex: 'none' }}>{showAvatar ? <Pia mood="wave" size={30} /> : null}</span> : null}
                      <div className={m.from === 'user' ? 'pia-bubble-user' : 'pia-bubble'}>{m.from === 'pia' ? <RichText text={m.text} /> : m.text}</div>
                    </div>
                  ) : null}

                  {m.card === 'lead' ? (
                    <form onSubmit={submitLead} className="pia-card" style={{ marginLeft: 36 }}>
                      <input className="pia-in" placeholder="Your name" value={lead.name} onChange={(e: ChangeEvent<HTMLInputElement>) => { setLead({ ...lead, name: e.target.value }); setLeadErr(''); }} aria-label="Your name" autoComplete="name" />
                      <input className="pia-in" placeholder="Business name" value={lead.business} onChange={(e: ChangeEvent<HTMLInputElement>) => setLead({ ...lead, business: e.target.value })} aria-label="Business name" autoComplete="organization" />
                      <span style={{ display: 'flex', gap: 6 }}>
                        <span className="pia-in" style={{ width: 'auto', flex: 'none', color: '#4B5170' }}>+91</span>
                        <input className="pia-in" type="tel" placeholder="WhatsApp number" value={lead.phone} onChange={(e: ChangeEvent<HTMLInputElement>) => { setLead({ ...lead, phone: e.target.value }); setLeadErr(''); }} aria-label="WhatsApp number" autoComplete="tel-national" />
                      </span>
                      <input className="pia-in" type="email" placeholder="Email (optional)" value={lead.email} onChange={(e: ChangeEvent<HTMLInputElement>) => setLead({ ...lead, email: e.target.value })} aria-label="Email (optional)" autoComplete="email" />
                      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, lineHeight: 1.4, color: '#4B5170' }}>
                        <input type="checkbox" checked={lead.consent} onChange={(e: ChangeEvent<HTMLInputElement>) => setLead({ ...lead, consent: e.target.checked })} style={{ accentColor: '#0B1028', marginTop: 2 }} />
                        PicAssist may contact me on WhatsApp, phone or email about this enquiry.
                      </label>
                      {leadErr ? <p role="alert" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#B91C1C' }}>{leadErr}</p> : null}
                      <button type="submit" disabled={leadBusy} className="pia-submit">{leadBusy ? 'Sending…' : 'Send my details'}</button>
                    </form>
                  ) : null}

                  {m.card === 'handoff' ? (
                    <div className="pia-card" style={{ marginLeft: 36 }}>
                      <a href={waLink(handoffText)} target="_blank" rel="noopener noreferrer" className="pia-submit" style={{ background: '#34D399', textDecoration: 'none', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0B1028" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z" /></svg>
                        WhatsApp the team
                      </a>
                      <a href={`tel:+${CONTACT.whatsapp}`} className="pia-chip" style={{ textAlign: 'center', textDecoration: 'none' }}>Call {CONTACT.phones[0]}</a>
                    </div>
                  ) : null}

                  {m.card === 'lead-done' ? (
                    <div className="pia-card" style={{ marginLeft: 36 }}>
                      <a href={waLink(handoffText)} target="_blank" rel="noopener noreferrer" className="pia-chip" style={{ textAlign: 'center', textDecoration: 'none' }}>Chat with the team on WhatsApp now</a>
                    </div>
                  ) : null}

                  {m.from === 'pia' && m === lastPia && m.chips && m.chips.length && !typing ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginLeft: 36 }}>
                      {m.chips.map((c) => (
                        <button key={c} type="button" className="pia-chip" onClick={() => send(c)}>{c}</button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
            {typing ? (
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
                <span style={{ width: 30, flex: 'none' }}><Pia mood="thinking" size={30} /></span>
                <div className="pia-bubble" style={{ display: 'flex', gap: 5, padding: '12px 14px' }}>
                  <span className="pa-dot" /><span className="pa-dot" style={{ animationDelay: '0.15s' }} /><span className="pa-dot" style={{ animationDelay: '0.3s' }} />
                </div>
              </div>
            ) : null}
          </div>

          <form onSubmit={(e: FormEvent) => { e.preventDefault(); send(input); }} style={{ display: 'flex', gap: 8, padding: '10px 12px', borderTop: '1px solid #EEE7DA', background: '#FFFFFF' }}>
            <input
              ref={inputRef}
              className="pia-in"
              style={{ borderRadius: 999, padding: '12px 16px' }}
              value={input}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setInput(e.target.value)}
              placeholder="Ask Pia anything about PicAssist…"
              aria-label="Message Pia"
              maxLength={500}
            />
            <button type="submit" aria-label="Send" disabled={!input.trim() || typing} style={{ width: 46, height: 46, flex: 'none', border: 'none', borderRadius: '50%', background: '#0B1028', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: !input.trim() || typing ? 0.5 : 1 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F5A524" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z" /></svg>
            </button>
          </form>
          <p style={{ margin: 0, padding: '0 12px 8px', background: '#FFFFFF', fontSize: 11, color: '#8C92B5', textAlign: 'center' }}>Pia is an AI assistant and answers from PicAssist information.</p>
        </div>
      ) : null}
    </div>
  );
}
