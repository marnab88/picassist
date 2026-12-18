'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Pia, { type Mood } from '../Pia';
import { PA_J } from '@/lib/data';

const DELAYS = ['0.25s', '0.9s', '1.6s', '2.2s'];

/** "Follow one customer": five auto-advancing steps with a phone mock-up. */
export default function Journey() {
  const [step, setStep] = useState(0);
  const [jShow, setShow] = useState(true);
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

  const goJ = (i: number, isAuto: boolean) => {
    setStep(i);
    setShow(false);
    setAuto(isAuto);
    clearTimeout(remount.current);
    remount.current = setTimeout(() => setShow(true), 40);
  };

  useEffect(() => {
    if (!auto || !inView) return;
    const t = setInterval(() => goJ((step + 1) % PA_J.length, true), 5000);
    return () => clearInterval(t);
  }, [auto, inView, step]);

  useEffect(() => () => clearTimeout(remount.current), []);

  const js = PA_J[step];
  const j = {
    ...js,
    mood: js.mood as Mood,
    items: js.items.map((m, i) => ({
      isMeta: m[0] === 'meta', isC: m[0] === 'c', isP: m[0] === 'p', isCard: m[0] === 'card',
      text: m[1], sub: m[2] || '', tag: m[3] || '', accent: m[4] || '#F5A524', delay: DELAYS[i],
    })),
  };
  const jTabs = PA_J.map((x, i) => {
    const on = i === step;
    return {
      num: '0' + (i + 1), label: x.label, title: x.title, pressed: on,
      bg: on ? '#141B3A' : 'transparent', numBg: on ? '#F5A524' : '#1F2750', numColor: on ? '#0B1028' : '#B8BDD9',
      labelColor: on ? '#F5A524' : '#8C92B5', titleColor: on ? '#FFFFFF' : '#B8BDD9',
      showBar: on && auto && inView && jShow, pick: () => goJ(i, false),
    };
  });

  return (
      <section ref={sectionRef} style={{ padding: "0 24px 96px" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "32px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "24px" }}>
            <div style={{ flex: "1 1 560px", minWidth: "0", display: "flex", flexDirection: "column", gap: "10px" }}>
              <p style={{ margin: "0", fontSize: "14px", fontWeight: "700", letterSpacing: "0.12em", textTransform: "uppercase", color: "#B45309" }}>Follow one customer</p>
              <h2 style={{ margin: "0", fontSize: "56px", lineHeight: "1.02", fontWeight: "800", letterSpacing: "-0.035em", color: "#0B1028" }}>One message in.<br /><span style={{ fontStyle: "italic", color: "#B45309" }}>A loyal customer out.</span></h2>
            </div>
            <p style={{ flex: "0 1 380px", margin: "0", fontSize: "17px", lineHeight: "1.6", color: "#4B5170" }}>Tap each step to see how Pia, your systems and your team turn a first hello into a repeat visit.</p>
          </div>
    
          <div style={{ background: "#0B1028", borderRadius: "32px", overflow: "hidden", color: "#FFFFFF" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", borderBottom: "1px solid #2B3463" }}>
              {jTabs.map((tb, idx_tb) => (<Fragment key={idx_tb}>
                <button type="button" onClick={tb.pick} aria-pressed={tb.pressed} style={{ position: "relative", display: "flex", flexDirection: "column", gap: "10px", padding: "24px 22px", background: tb.bg, border: "none", borderRight: "1px solid #2B3463", color: "#FFFFFF", fontFamily: "inherit", textAlign: "left", cursor: "pointer", transition: "background 0.3s" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "10px" }}><span style={{ width: "28px", height: "28px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px", fontWeight: "800", background: tb.numBg, color: tb.numColor, transition: "background 0.3s" }}>{tb.num}</span><span style={{ fontSize: "12px", fontWeight: "800", letterSpacing: "0.12em", color: tb.labelColor }}>{tb.label}</span></span>
                  <span style={{ fontSize: "17px", fontWeight: "600", color: tb.titleColor }}>{tb.title}</span>
                  {tb.showBar && (<><span className="pa-bar5" style={{ position: "absolute", left: "0", bottom: "0", height: "4px", background: "#F5A524" }}></span></>)}
                </button>
              </Fragment>))}
            </div>
    
            <Fragment key={step}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "40px", padding: "48px 40px", alignItems: "center" }}>
                <div className="pa-panel" style={{ flex: "1 1 380px", minWidth: "0", display: "flex", flexDirection: "column", gap: "20px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
                    <span style={{ width: "64px", height: "64px", flex: "none", borderRadius: "18px", background: "#F5A524", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#0B1028" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={j.icon}></path></svg></span>
                    <h3 style={{ margin: "0", fontSize: "40px", lineHeight: "1.05", fontWeight: "800", letterSpacing: "-0.03em" }}>{j.big}</h3>
                  </div>
                  <p style={{ margin: "0", fontSize: "18px", lineHeight: "1.6", color: "#C9CDE6", maxWidth: "460px" }}>{j.desc}</p>
                  <p style={{ margin: "0", fontSize: "14px", fontWeight: "600", color: "#34D399" }}>{j.who}</p>
                </div>
                <div style={{ flex: "1 1 460px", minWidth: "0", position: "relative", height: "470px", borderRadius: "24px", backgroundColor: "#10173A", backgroundImage: "radial-gradient(#2B3463 1.2px, transparent 1.2px)", backgroundSize: "18px 18px", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <div className="pa-orbit" style={{ position: "absolute", width: "420px", height: "420px", borderRadius: "50%", border: "1.5px dashed #3A4478" }}></div>
                  <div className="pa-orbit2" style={{ position: "absolute", width: "300px", height: "300px", borderRadius: "50%", border: "1.5px dashed #2B3463" }}><span style={{ position: "absolute", top: "-6px", left: "50%", width: "12px", height: "12px", marginLeft: "-6px", borderRadius: "50%", background: "#F5A524" }}></span></div>
                  <div className="pa-phone" style={{ position: "relative", width: "270px", background: "#FFFFFF", border: "8px solid #1F2750", borderRadius: "34px", overflow: "hidden", color: "#0B1028" }}>
                    <div style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: "10px", borderBottom: "1px solid #EEE7DA" }}>
                      <span style={{ width: "30px", height: "30px", borderRadius: "9px", background: "#0E9F6E", color: "#FFFFFF", fontSize: "13px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center" }}>G</span>
                      <span style={{ display: "flex", flexDirection: "column" }}><strong style={{ fontSize: "14px" }}>Glow Studio</strong><span style={{ fontSize: "11px", color: "#4B5170" }}>Powered by PicAssist</span></span>
                    </div>
                    <div style={{ background: "#F4EFE6", padding: "14px 12px", minHeight: "290px", display: "flex", flexDirection: "column", gap: "9px", fontSize: "13px", lineHeight: "1.45" }}>
                      {j.items.map((it, idx_it) => (<Fragment key={idx_it}>
                        {it.isMeta && (<><span className="pa-msg" style={{ alignSelf: "center", fontSize: "10.5px", fontWeight: "700", letterSpacing: "0.08em", color: "#4B5170", animationDelay: it.delay }}>{it.text}</span></>)}
                        {it.isC && (<><div className="pa-msg" style={{ alignSelf: "flex-end", maxWidth: "84%", background: "#D9F2E3", borderRadius: "12px 12px 4px 12px", padding: "8px 10px", animationDelay: it.delay }}>{it.text}</div></>)}
                        {it.isP && (<><div className="pa-msg" style={{ alignSelf: "flex-start", maxWidth: "88%", background: "#FFFFFF", borderRadius: "12px 12px 12px 4px", padding: "8px 10px", animationDelay: it.delay }}>{it.text}</div></>)}
                        {it.isCard && (<><div className="pa-msg" style={{ background: "#FFFFFF", border: "1px solid #EADFCB", borderLeft: `4px solid ${it.accent}`, borderRadius: "12px", padding: "10px 12px", display: "flex", flexDirection: "column", gap: "3px", animationDelay: it.delay }}><span style={{ fontSize: "10.5px", fontWeight: "800", letterSpacing: "0.08em", color: "#B45309" }}>{it.tag}</span><strong style={{ fontSize: "14px" }}>{it.text}</strong><span style={{ fontSize: "12px", color: "#4B5170" }}>{it.sub}</span></div></>)}
                      </Fragment>))}
                    </div>
                  </div>
                  <div className="pa-panel" style={{ position: "absolute", right: "18px", bottom: "10px" }}>
                    <Pia mood={j.mood} size={120} />
                  </div>
                </div>
              </div>
            </Fragment>
          </div>
        </div>
      </section>
  );
}
