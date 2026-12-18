'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Pia, { type Mood } from '../Pia';
import { PA_IND } from '@/lib/data';

const DELAYS = ['0s', '1.5s', '2.3s', '2.9s'];

/** "Try it: tap your business": industry tiles with an animated sample chat. */
export default function Industries() {
  const [picked, setPicked] = useState('clinic');
  const [show, setShow] = useState(true);
  const [auto, setAuto] = useState(true);
  const remount = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sectionRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const go = (id: string, isAuto: boolean) => {
    setPicked(id);
    setShow(false);
    setAuto(isAuto);
    clearTimeout(remount.current);
    remount.current = setTimeout(() => setShow(true), 40);
  };

  useEffect(() => {
    if (!auto || !inView) return;
    const t = setInterval(() => {
      const i = PA_IND.findIndex((x) => x.id === picked);
      go(PA_IND[(i + 1) % PA_IND.length].id, true);
    }, 6000);
    return () => clearInterval(t);
  }, [auto, inView, picked]);

  useEffect(() => () => clearTimeout(remount.current), []);

  const c = PA_IND.find((x) => x.id === picked) || PA_IND[0];
  const msgs: { isTyping: boolean; isC: boolean; isP: boolean; text?: string; time?: string; delay: string }[] = [];
  c.chat.forEach((m, i) => {
    if (m[0] === 'p' && i === 1) msgs.push({ isTyping: true, isC: false, isP: false, delay: '0.45s' });
    msgs.push({ isTyping: false, isC: m[0] === 'c', isP: m[0] === 'p', text: m[1], time: m[2], delay: DELAYS[i] });
  });
  const cur = { ...c, mood: c.mood as Mood, msgs };
  const industries = PA_IND.map((x) => {
    const on = x.id === picked;
    return {
      id: x.id, name: x.name, icon: x.icon, pressed: on,
      bg: on ? '#0B1028' : '#FFFFFF', color: on ? '#FFFFFF' : '#0B1028',
      border: on ? '#0B1028' : x.id === 'other' ? '#F5A524' : '#EADFCB',
      iconColor: on ? '#F5A524' : '#B45309',
      showBar: on && auto && inView && show, pick: () => go(x.id, false),
    };
  });

  return (
      <section ref={sectionRef} id="industries" style={{ padding: "0 24px 96px" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "28px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxWidth: "760px" }}>
            <p style={{ margin: "0", fontSize: "14px", fontWeight: "700", letterSpacing: "0.12em", textTransform: "uppercase", color: "#B45309" }}>Try it: tap your business</p>
            <h2 style={{ margin: "0", fontSize: "44px", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>One assistant for every business that gets WhatsApp messages</h2>
            <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.6", color: "#4B5170" }}>Pick an industry and watch Pia handle a sample chat. Don't see yours? Choose Other: Pia learns any business from its own services, prices and hours.</p>
          </div>
    
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(118px, 1fr))", gap: "10px" }}>
            {industries.map((it, idx_it) => (<Fragment key={idx_it}>
              <button type="button" className="pa-tile" onClick={it.pick} aria-pressed={it.pressed} style={{ position: "relative", overflow: "hidden", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "10px", minHeight: "100px", padding: "16px", borderRadius: "18px", border: `1.5px solid ${it.border}`, background: it.bg, color: it.color, fontFamily: "inherit", fontSize: "15px", fontWeight: "700", lineHeight: "1.25", textAlign: "left", cursor: "pointer", transition: "background 0.3s, color 0.3s, transform 0.25s" }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={it.iconColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={it.icon}></path></svg>
                <span>{it.name}</span>
                {it.showBar && (<><span className="pa-bar" style={{ position: "absolute", left: "0", bottom: "0", height: "4px", background: "#F5A524" }}></span></>)}
              </button>
            </Fragment>))}
          </div>
    
          <Fragment key={picked}>
            <div className="pa-panel" style={{ background: "#0B1028", color: "#FFFFFF", borderRadius: "32px", padding: "40px", display: "flex", flexWrap: "wrap", gap: "40px", boxSizing: "border-box" }}>
              <div style={{ flex: "1 1 380px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
                <p style={{ margin: "0", fontSize: "13px", fontWeight: "700", letterSpacing: "0.12em", textTransform: "uppercase", color: "#F5A524" }}>{cur.name}</p>
                <h3 style={{ margin: "0", fontSize: "32px", lineHeight: "1.15", fontWeight: "800", letterSpacing: "-0.02em" }}>{cur.headline}</h3>
                <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.6", color: "#B8BDD9" }}>{cur.line}</p>
                <ul style={{ margin: "0", padding: "0", listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" }}>
                  {cur.tasks.map((t, idx_t) => (<Fragment key={idx_t}>
                    <li style={{ display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "15px", lineHeight: "1.5", color: "#E4E6F3" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><path d="M5 12l5 5L20 7"></path></svg><span>{t}</span></li>
                  </Fragment>))}
                </ul>
                <div style={{ display: "flex", alignItems: "center", gap: "16px", marginTop: "auto" }}>
                  <Pia mood={cur.mood} size={110} />
                  <a href="#" style={{ color: "#F5A524", fontWeight: "700", fontSize: "15px" }}>{cur.cta}</a>
                </div>
              </div>
              <div style={{ flex: "1 1 400px", minWidth: "0", background: "#F4EFE6", borderRadius: "24px", overflow: "hidden", display: "flex", flexDirection: "column", color: "#0B1028" }}>
                <div style={{ background: "#0E2A4A", padding: "14px 18px", display: "flex", alignItems: "center", gap: "10px" }}>
                  <div style={{ width: "36px", height: "36px", borderRadius: "50%", background: "#34D399", color: "#0B1028", fontWeight: "800", fontSize: "14px", display: "flex", alignItems: "center", justifyContent: "center" }}>{cur.initials}</div>
                  <div style={{ display: "flex", flexDirection: "column" }}><span style={{ fontSize: "15px", fontWeight: "700", color: "#FFFFFF" }}>{cur.biz}</span><span style={{ fontSize: "12px", color: "#A7F3D0" }}>replies instantly</span></div>
                </div>
                <div style={{ padding: "18px 16px 22px", display: "flex", flexDirection: "column", gap: "10px", fontSize: "14.5px", lineHeight: "1.45", minHeight: "300px" }}>
                  {cur.msgs.map((m, idx_m) => (<Fragment key={idx_m}>
                    {m.isTyping && (<>
                      <div className="pa-typing" style={{ alignSelf: "flex-start", background: "#FFFFFF", borderRadius: "14px", padding: "12px 14px", display: "flex", gap: "5px", animationDelay: m.delay }}><span className="pa-dot"></span><span className="pa-dot" style={{ animationDelay: "0.15s" }}></span><span className="pa-dot" style={{ animationDelay: "0.3s" }}></span></div>
                    </>)}
                    {m.isC && (<>
                      <div className="pa-msg" style={{ alignSelf: "flex-end", maxWidth: "80%", background: "#D9F2E3", borderRadius: "14px 14px 4px 14px", padding: "9px 12px", animationDelay: m.delay }}>{m.text} <span style={{ fontSize: "11px", color: "#4B5170" }}>{m.time}</span></div>
                    </>)}
                    {m.isP && (<>
                      <div className="pa-msg" style={{ alignSelf: "flex-start", maxWidth: "86%", background: "#FFFFFF", borderRadius: "14px 14px 14px 4px", padding: "9px 12px", animationDelay: m.delay }}>{m.text} <span style={{ fontSize: "11px", color: "#4B5170" }}>{m.time}</span></div>
                    </>)}
                  </Fragment>))}
                </div>
              </div>
            </div>
          </Fragment>
    
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
            <p style={{ margin: "0", fontSize: "16px", color: "#4B5170" }}>Whatever you sell, Pia replies from your own services, prices and timings.</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
              <a href="/signup" style={{ background: "#0B1028", color: "#FFFFFF", textDecoration: "none", fontWeight: "700", padding: "14px 22px", borderRadius: "999px" }}>Start free trial</a>
              <a href="#" style={{ border: "1.5px solid #0B1028", color: "#0B1028", textDecoration: "none", fontWeight: "700", padding: "14px 22px", borderRadius: "999px" }}>Book a demo</a>
            </div>
          </div>
        </div>
      </section>
  );
}
