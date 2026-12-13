'use client';

import { Fragment, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { PA_BIZ, PA_FEATS } from '@/lib/data';

type Biz = (typeof PA_BIZ)[number];
type NodeId = 'start' | 'book' | 'slot0' | 'slot1' | 'pay' | 'prices' | 'location' | 'team' | 'hindi' | 'unknown';
type DemoNode = { say?: string; reply: string; btns: NodeId[]; f?: string };
type Msg = { c: boolean; t: string };

function demoNode(id: NodeId, b: Biz): DemoNode {
  const pay = b.adv > 0;
  const booked = (slot: string): DemoNode => ({
    say: slot,
    reply: 'Booked: ' + slot + b.who + '. I\u2019ll remind you a day before and 2 hours before.' + (pay ? '\nTo confirm, please pay a \u20b9' + b.adv + ' advance.' : ''),
    btns: pay ? ['pay', 'location'] : ['location', 'team'],
    f: 'remind',
  });
  const N: Record<NodeId, DemoNode> = {
    start: { reply: 'Hi! Thanks for messaging ' + b.name + '. I\u2019m Pia, the assistant here. How can I help you today?', btns: ['book', 'prices', 'location', 'team'] },
    book: { say: 'I\u2019d like to book ' + b.bookWhat, reply: 'Sure! These slots are free. Which one suits you?', btns: ['slot0', 'slot1'], f: 'book' },
    slot0: booked(b.slots[0]),
    slot1: booked(b.slots[1]),
    pay: { say: 'Send the payment link', reply: 'Here\u2019s your secure UPI link for \u20b9' + b.adv + ': pay.picassist.in/x7k2\nI\u2019ll confirm here as soon as it\u2019s paid.', btns: ['location', 'team'], f: 'pay' },
    prices: { say: 'What are your prices?', reply: b.prices, btns: ['book', 'location'], f: 'ai' },
    location: { say: 'Where are you, and what are your timings?', reply: b.location, btns: ['book', 'team'], f: 'ai' },
    team: { say: 'Can I talk to someone?', reply: 'Of course. I\u2019ve passed this chat to our ' + b.staff + ' team with a short summary. They\u2019ll reply right here shortly.', btns: ['book'], f: 'handoff' },
    hindi: { reply: 'Bilkul! Aap kab aana chahenge? Main free slots bhej deti hoon.', btns: ['slot0', 'slot1'], f: 'lang' },
    unknown: { reply: 'Good question! I don\u2019t want to guess, so I\u2019ve asked the ' + b.staff + ' team. They\u2019ll reply here soon.', btns: ['book', 'prices'], f: 'handoff' },
  };
  return N[id];
}

function demoMatch(text: string): NodeId {
  const t = text.toLowerCase();
  if (/(kab|chahiye|karna|hai|kya|bhai|ji\b|namaste)/.test(t)) return 'hindi';
  if (/(price|cost|fee|rate|charge|how much|menu|plan)/.test(t)) return 'prices';
  if (/(book|appointment|slot|visit|reserve|table|trial)/.test(t)) return 'book';
  if (/(where|location|address|time|timing|open|close|hours)/.test(t)) return 'location';
  if (/(pay|upi|advance|link)/.test(t)) return 'pay';
  if (/(human|person|someone|call|team|staff|talk)/.test(t)) return 'team';
  return 'unknown';
}

/** Live demo: a scripted WhatsApp chat with Pia. Runs fully in the browser. */
export default function LiveDemo() {
  const [bizId, setBizId] = useState('clinic');
  const [msgList, setMsgList] = useState<Msg[]>([]);
  const [btnIds, setBtnIds] = useState<NodeId[]>([]);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState('');
  const [tried, setTried] = useState<Record<string, boolean>>({});
  const bodyRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const bz = PA_BIZ.find((x) => x.id === bizId) || PA_BIZ[0];

  const demoStart = (id: string) => {
    const b = PA_BIZ.find((x) => x.id === id) || PA_BIZ[0];
    const n = demoNode('start', b);
    clearTimeout(timer.current);
    setBizId(id);
    setMsgList([{ c: false, t: n.reply }]);
    setBtnIds(n.btns);
    setTyping(false);
    setInput('');
  };

  const demoGo = (id: NodeId, typed?: string) => {
    if (typing) return;
    const n = demoNode(id, bz);
    const said = typed || n.say;
    if (said) setMsgList((m) => [...m, { c: true, t: said }]);
    setBtnIds([]);
    setTyping(true);
    setInput('');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (n.f) setTried((t) => ({ ...t, [n.f as string]: true }));
      setMsgList((m) => [...m, { c: false, t: n.reply }]);
      setBtnIds(n.btns);
      setTyping(false);
    }, 1100);
  };

  useEffect(() => {
    demoStart('clinic');
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [msgList, typing, btnIds]);

  const labels: Record<NodeId, string> = {
    start: '', hindi: '', unknown: '',
    book: bz.id === 'cafe' ? 'Book a table' : bz.id === 'gym' ? 'Book a free trial' : bz.id === 'realestate' ? 'Book a site visit' : 'Book a visit',
    prices: 'Services & prices', location: 'Location & timings', team: 'Talk to the team', pay: 'Pay advance by UPI',
    slot0: bz.slots[0], slot1: bz.slots[1],
  };

  const biz = bz;
  const msgs = msgList.map((m) => ({ isC: m.c, isP: !m.c, text: m.t }));
  const showBtns = !typing && btnIds.length > 0;
  const btns = btnIds.map((id) => ({ label: labels[id], go: () => demoGo(id) }));
  const onType = (e: ChangeEvent<HTMLInputElement>) => setInput(e.target.value);
  const onSend = (e: FormEvent) => {
    e.preventDefault();
    const v = input.trim();
    if (v) demoGo(demoMatch(v), v);
  };
  const reset = () => demoStart(bizId);
  const bizTabs = PA_BIZ.map((x) => ({
    name: x.tab, pressed: x.id === bz.id,
    bg: x.id === bz.id ? '#FFF8EE' : 'transparent', color: x.id === bz.id ? '#0B1028' : '#D6D9EE',
    pick: () => demoStart(x.id),
  }));
  const feats = PA_FEATS.map((f) => {
    const on = !!tried[f.k];
    return { ...f, on, bg: on ? '#FFFFFF' : '#F7F1E6', border: on ? '#F5A524' : '#E2D6BF', iconBg: on ? '#0B1028' : '#FFFFFF', iconColor: on ? '#F5A524' : '#B45309' };
  });

  return (
      <section id="features" style={{ padding: "96px 24px", background: "#EFE6D6" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "flex", flexWrap: "wrap", gap: "56px", alignItems: "flex-start" }}>
          <div style={{ flex: "1 1 400px", minWidth: "0", display: "flex", flexDirection: "column", gap: "18px" }}>
            <p style={{ margin: "0", fontSize: "14px", fontWeight: "700", letterSpacing: "0.12em", textTransform: "uppercase", color: "#B45309" }}>Live demo</p>
            <h2 style={{ margin: "0", fontSize: "52px", lineHeight: "1.04", fontWeight: "800", letterSpacing: "-0.035em" }}>Chat with Pia <span style={{ fontStyle: "italic", color: "#B45309" }}>right here.</span></h2>
            <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.6", color: "#4B5170" }}>Pick a business, tap a reply or type your own question. Every feature you try lights up below.</p>
            <ul style={{ margin: "8px 0 0", padding: "0", listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" }}>
              {feats.map((f, idx_f) => (<Fragment key={idx_f}>
                <li style={{ display: "flex", alignItems: "center", gap: "14px", background: f.bg, border: `1.5px solid ${f.border}`, borderRadius: "16px", padding: "14px 16px", transition: "background 0.4s, border-color 0.4s" }}>
                  <span style={{ width: "40px", height: "40px", flex: "none", borderRadius: "12px", background: f.iconBg, display: "flex", alignItems: "center", justifyContent: "center", transition: "background 0.4s" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={f.iconColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={f.icon}></path></svg></span>
                  <span style={{ flex: "1", display: "flex", flexDirection: "column", gap: "2px" }}><strong style={{ fontSize: "15.5px", color: "#0B1028" }}>{f.name}</strong><span style={{ fontSize: "13.5px", lineHeight: "1.45", color: "#4B5170" }}>{f.desc}</span></span>
                  {f.on && (<><span className="pa-msg" style={{ flex: "none", fontSize: "12px", fontWeight: "800", color: "#0B1028", background: "#F5A524", borderRadius: "999px", padding: "4px 10px" }}>Tried</span></>)}
                </li>
              </Fragment>))}
            </ul>
          </div>
    
          <div style={{ flex: "1 1 460px", minWidth: "0", display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ alignSelf: "flex-start", display: "flex", flexWrap: "wrap", gap: "4px", background: "#0B1028", borderRadius: "999px", padding: "5px" }}>
              {bizTabs.map((b, idx_b) => (<Fragment key={idx_b}>
                <button type="button" onClick={b.pick} aria-pressed={b.pressed} style={{ border: "none", borderRadius: "999px", padding: "10px 16px", fontFamily: "inherit", fontSize: "14.5px", fontWeight: "700", cursor: "pointer", background: b.bg, color: b.color, transition: "background 0.3s, color 0.3s" }}>{b.name}</button>
              </Fragment>))}
            </div>
            <div style={{ background: "#FFFFFF", borderRadius: "28px", overflow: "hidden", border: "1px solid #DCCFB6", display: "flex", flexDirection: "column" }}>
              <div style={{ background: "#0B1028", color: "#FFFFFF", padding: "16px 20px", display: "flex", alignItems: "center", gap: "12px" }}>
                <span style={{ width: "44px", height: "44px", borderRadius: "50%", background: "#FFF8EE", color: "#0B1028", fontWeight: "800", fontSize: "15px", display: "flex", alignItems: "center", justifyContent: "center" }}>{biz.initials}</span>
                <span style={{ flex: "1", display: "flex", flexDirection: "column", gap: "2px" }}><strong style={{ fontSize: "17px" }}>{biz.name}</strong><span style={{ fontSize: "12.5px", color: "#B8BDD9" }}>Business account, {biz.city}</span></span>
                <span style={{ fontSize: "11px", fontWeight: "800", letterSpacing: "0.06em", color: "#0B1028", background: "#F5A524", borderRadius: "999px", padding: "5px 10px" }}>PIA ON</span>
              </div>
              <div ref={bodyRef} style={{ height: "440px", overflowY: "auto", background: "#F4EFE6", padding: "18px 16px", display: "flex", flexDirection: "column", gap: "10px", fontSize: "14.5px", lineHeight: "1.45", color: "#0B1028" }}>
                <span style={{ alignSelf: "center", fontSize: "12px", background: "#FFFFFF", borderRadius: "999px", padding: "4px 12px", color: "#4B5170" }}>Today</span>
                {msgs.map((m, idx_m) => (<Fragment key={idx_m}>
                  {m.isC && (<><div className="pa-msg" style={{ alignSelf: "flex-end", maxWidth: "80%", background: "#D9F2E3", borderRadius: "14px 14px 4px 14px", padding: "9px 13px" }}>{m.text}</div></>)}
                  {m.isP && (<><div className="pa-msg" style={{ alignSelf: "flex-start", maxWidth: "86%", background: "#FFFFFF", borderRadius: "14px 14px 14px 4px", padding: "9px 13px", whiteSpace: "pre-line" }}>{m.text}</div></>)}
                </Fragment>))}
                {typing && (<><div style={{ alignSelf: "flex-start", background: "#FFFFFF", borderRadius: "14px", padding: "12px 14px", display: "flex", gap: "5px" }}><span className="pa-dot"></span><span className="pa-dot" style={{ animationDelay: "0.15s" }}></span><span className="pa-dot" style={{ animationDelay: "0.3s" }}></span></div></>)}
                {showBtns && (<>
                  <div className="pa-msg" style={{ display: "flex", flexWrap: "wrap", gap: "8px", paddingTop: "4px" }}>
                    {btns.map((q, idx_q) => (<Fragment key={idx_q}>
                      <button type="button" onClick={q.go} style={{ background: "#FFFFFF", border: "1.5px solid #E7C98F", color: "#92400E", borderRadius: "999px", padding: "10px 16px", fontFamily: "inherit", fontSize: "14px", fontWeight: "700", cursor: "pointer" }}>{q.label}</button>
                    </Fragment>))}
                  </div>
                </>)}
              </div>
              <form onSubmit={onSend} style={{ display: "flex", gap: "10px", padding: "12px 14px", borderTop: "1px solid #EEE7DA", background: "#FFFFFF" }}>
                <label htmlFor="pa-demo-input" style={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" }}>Type a question</label>
                <input id="pa-demo-input" type="text" value={input} onChange={onType} placeholder="Type a question, e.g. timings?" style={{ flex: "1", minWidth: "0", border: "1.5px solid #E7DDCB", background: "#FFF8EE", borderRadius: "999px", padding: "12px 18px", fontFamily: "inherit", fontSize: "15px", color: "#0B1028", outline: "none" }} />
                <button type="submit" aria-label="Send" style={{ width: "48px", height: "48px", flex: "none", border: "none", borderRadius: "50%", background: "#0B1028", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F5A524" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z"></path></svg></button>
              </form>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "10px", fontSize: "14px" }}>
              <a href="#" style={{ color: "#92400E", fontWeight: "700" }}>Try Pia on your own WhatsApp</a>
              <button type="button" onClick={reset} style={{ background: "none", border: "none", padding: "0", fontFamily: "inherit", fontSize: "14px", fontWeight: "600", color: "#4B5170", cursor: "pointer", textDecoration: "underline" }}>Restart chat</button>
            </div>
          </div>
        </div>
      </section>
  );
}
