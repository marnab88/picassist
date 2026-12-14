'use client';

import { Fragment, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Pia, { type Mood } from '../Pia';
import { postJson } from '@/lib/api';
import { saveSession, trialEnd } from '@/lib/session';
import GoogleButton, { type GoogleProfile } from '../auth/GoogleButton';

const SU_STEPS = [['Your account', 'Login details'], ['Your business', 'Name, industry, team'], ['WhatsApp number', 'Connect through Meta'], ['Teach Pia', 'Website, languages, hours'], ['Choose plan', 'Free for 14 days']];
const SU_TIPS = [
  'Hi, I\u2019m Pia! Let\u2019s get your account ready. It takes less than a minute.',
  'Pick your industry and I\u2019ll load the common questions your customers ask.',
  'Keep using the WhatsApp Business app on your phone. I work on the same number.',
  'Paste your website and I\u2019ll learn your services and prices in seconds.',
  'No card needed. I\u2019ll remind you before your trial ends.',
];
const SU_MOODS: Mood[] = ['wave', 'thinking', 'wave', 'thinking', 'booked'];
// [label, api value, icon path]
const SU_IND = [
  ['Clinic', 'clinic', 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
  ['Salon / spa', 'salon', 'M6 6m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M6 18m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M8.1 8.1L20 20M8.1 15.9L20 4'],
  ['Gym / yoga', 'gym', 'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12'],
  ['Coaching', 'coaching', 'M4 19V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM8 7h8'],
  ['Real estate', 'real_estate', 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6'],
  ['Restaurant', 'restaurant', 'M7 3v8a2 2 0 0 0 2 2v8M11 3v8M3 3v8a2 2 0 0 0 2 2M17 21V3c2.5 1 4 3.5 4 7h-4'],
  ['Home services', 'home_services', 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z'],
  ['Garage', 'garage', 'M5 16h14M3 16v-4l2-5h14l2 5v4M7 16v2M17 16v2'],
  ['Other', 'other', 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z'],
];
const SU_TEAM = [['Just me', 'just_me'], ['2 to 5', '2_5'], ['6 to 20', '6_20'], ['20+', '20_plus']];
const SU_LANGS = ['English', 'Hindi', 'Hinglish', 'Marathi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Bengali', 'Gujarati', 'Arabic'];
const SU_PLANS = [['Starter', '\u20b91,299', '600 AI replies, 2 team members', ''], ['Growth', '\u20b93,499', '2,500 AI replies, unlimited team', 'MOST POPULAR'], ['Pro', '\u20b98,999', '7,000 AI replies, 3 numbers', '']];

type Values = {
  name: string; email: string; phone: string; pass: string; biz: string; city: string; otherInd: string;
  wa: string; site: string; open: string; close: string; terms: boolean;
};
type TextKey = Exclude<keyof Values, 'terms'>;
const TEXT_KEYS: TextKey[] = ['name', 'email', 'phone', 'pass', 'biz', 'city', 'otherInd', 'wa', 'site', 'open', 'close'];

const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL || '/dashboard';

/** Five-step free-trial signup. Everything is sent to POST /api/v1/auth/register at the end. */
export default function SignupWizard() {
  const [step, setStep] = useState(0);
  const [err, setErr] = useState('');
  const [ind, setInd] = useState('');
  const [team, setTeam] = useState('');
  const [num, setNum] = useState('existing');
  const [conn, setConn] = useState<'idle' | 'busy' | 'done'>('idle');
  const [scanState, setScanState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [langList, setLangList] = useState<string[]>(['English', 'Hindi']);
  const [plan, setPlan] = useState('Growth');
  const [submitting, setSubmitting] = useState(false);
  const [google, setGoogle] = useState<{ credential: string; profile: GoogleProfile } | null>(null);
  const [v, setV] = useState<Values>({ name: '', email: '', phone: '', pass: '', biz: '', city: '', otherInd: '', wa: '', site: '', open: '10:00', close: '20:00', terms: false });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  const fail = (msg: string) => { setErr(''); later(() => setErr(msg), 20); };
  const go = (n: number) => { setStep(n); setErr(''); };

  const check = (n: number): string => {
    if (n === 0) {
      if (!v.name.trim()) return 'Please enter your name.';
      if (!/^\S+@\S+\.\S+$/.test(v.email)) return 'Please enter a valid email address.';
      if (v.phone.replace(/\D/g, '').length !== 10) return 'Please enter a 10-digit mobile number.';
      if (!google && (v.pass.length < 8 || !/[0-9]/.test(v.pass) || !/[a-zA-Z]/.test(v.pass))) return 'Your password needs at least 8 characters, with letters and numbers.';
    }
    if (n === 1) {
      if (!v.biz.trim()) return 'Please enter your business name.';
      if (!ind) return 'Please choose your industry.';
      if (ind === 'other' && !v.otherInd.trim()) return 'Tell us what kind of business it is.';
    }
    if (n === 2 && conn !== 'done' && v.wa.replace(/\D/g, '').length !== 10) return 'Enter your 10-digit WhatsApp number, or choose Do this later.';
    if (n === 4 && !v.terms) return 'Please accept the terms to continue.';
    return '';
  };

  const submit = async () => {
    setSubmitting(true);
    const res = await postJson('/auth/register', {
      name: v.name.trim(),
      email: v.email.trim(),
      phone: v.phone.replace(/\D/g, ''),
      password: google ? null : v.pass,
      google_credential: google?.credential ?? null,
      business_name: v.biz.trim(),
      city: v.city.trim() || null,
      industry: ind,
      industry_other: ind === 'other' ? v.otherInd.trim() : null,
      team_size: team || null,
      whatsapp_number: v.wa.replace(/\D/g, '') || null,
      number_type: num,
      website_url: v.site.trim() || null,
      languages: langList,
      opens_at: v.open || null,
      closes_at: v.close || null,
      plan: plan.toLowerCase(),
      terms: v.terms,
    });
    setSubmitting(false);
    if (res.ok) {
      const data = res.data as { token?: string; business?: { trial_ends_at?: string } } | undefined;
      saveSession({
        name: v.name.trim(), email: v.email.trim(), phone: v.phone.replace(/\D/g, ''),
        avatar: google?.profile.picture ?? null, viaGoogle: !!google,
        business: v.biz.trim(), industry: ind, industryOther: ind === 'other' ? v.otherInd.trim() : null, city: v.city.trim() || null,
        plan: plan.toLowerCase(), whatsapp: v.wa.replace(/\D/g, '') || null, whatsappConnected: conn === 'done',
        website: v.site.trim() || null, languages: langList, opensAt: v.open || null, closesAt: v.close || null,
        trialEndsAt: data?.business?.trial_ends_at || trialEnd(), token: data?.token,
      });
      go(5);
    } else {
      fail(res.error);
    }
  };

  const set = {} as Record<TextKey, (e: ChangeEvent<HTMLInputElement>) => void>;
  TEXT_KEYS.forEach((k) => { set[k] = (e) => { setV((old) => ({ ...old, [k]: e.target.value })); setErr(''); }; });

  const p = v.pass;
  const score = (p.length >= 8 ? 1 : 0) + (/[0-9]/.test(p) && /[a-zA-Z]/.test(p) ? 1 : 0) + (/[^a-zA-Z0-9]/.test(p) || p.length >= 12 ? 1 : 0);
  const pwCol = ['#F87171', '#F5A524', '#34D399'][Math.max(0, score - 1)];
  const done = step >= 5;
  const pick = (on: boolean) => ({ border: on ? '#F5A524' : '#2B3463', bg: on ? 'rgba(245,165,36,0.12)' : 'rgba(255,255,255,0.03)', pressed: on });
  const chip = (on: boolean) => ({ border: on ? '#F5A524' : '#2B3463', bg: on ? '#F5A524' : 'transparent', color: on ? '#0B1028' : '#D6D9EE', pressed: on });

  const stepNo = Math.min(step + 1, 5);
  const pct = done ? 100 : step * 20;
  const show1 = step === 0, show2 = step === 1, show3 = step === 2, show4 = step === 3, show5 = step === 4, showDone = done;
  const piaMood: Mood = done ? 'booked' : SU_MOODS[step];
  const piaTip = done ? 'All set! I\u2019m now answering your customers 24x7.' : SU_TIPS[step];
  const firstName = v.name.trim().split(' ')[0] || 'there';
  const pw = {
    c1: p.length ? pwCol : '#2B3463', c2: score >= 2 ? pwCol : '#2B3463', c3: score >= 3 ? pwCol : '#2B3463',
    label: !p.length ? 'Use letters, numbers and a symbol' : ['Too short', 'Okay', 'Good', 'Strong'][score],
  };
  const steps = SU_STEPS.map((s, i) => {
    const isDone = i < step || done, isOn = i === step && !done;
    return {
      title: s[0], sub: s[1], mark: isDone ? '\u2713' : String(i + 1), pulse: isOn ? 'su-pulse' : '',
      dotBg: isDone ? '#34D399' : isOn ? '#F5A524' : 'transparent', dotColor: isDone || isOn ? '#0B1028' : '#8C92B5',
      dotBorder: isDone ? '#34D399' : isOn ? '#F5A524' : '#3A4478', titleColor: isDone || isOn ? '#FFFFFF' : '#8C92B5',
      line: isDone ? '#34D399' : '#2B3463', lineOp: i === SU_STEPS.length - 1 ? 0 : 1,
    };
  });
  const next = (e: FormEvent) => {
    e.preventDefault();
    const m = check(step);
    if (m) fail(m);
    else if (step === 4) submit();
    else go(step + 1);
  };
  const back = () => go(Math.max(0, step - 1));
  const skip = () => go(3);
  const onGoogle = (credential: string, profile: GoogleProfile) => {
    setGoogle({ credential, profile });
    setV((old) => ({ ...old, name: profile.name || old.name, email: profile.email, pass: '' }));
    setErr('');
  };
  const dropGoogle = () => { setGoogle(null); setV((old) => ({ ...old, email: '' })); };
  const inds = SU_IND.map((x) => ({ name: x[0], icon: x[2], ic: ind === x[1] ? '#F5A524' : '#8C92B5', ...pick(ind === x[1]), pick: () => { setInd(x[1]); setErr(''); } }));
  const isOther = ind === 'other';
  const teams = SU_TEAM.map((x) => ({ name: x[0], ...chip(team === x[1]), pick: () => setTeam(x[1]) }));
  const numOpts = [
    ['existing', 'Use my existing number', 'Keep the WhatsApp Business app on your phone. Pia works alongside you.'],
    ['new', 'Use a new number', 'A fresh number only for Pia and your team inbox.'],
  ].map((o) => ({ title: o[1], sub: o[2], ...pick(num === o[0]), pick: () => setNum(o[0]) }));
  const connIdle = conn === 'idle', connBusy = conn === 'busy', connDone = conn === 'done';
  // Meta Embedded Signup goes here; for now the connection is simulated.
  const connect = () => { setConn('busy'); setErr(''); later(() => setConn('done'), 2200); };
  const scanning = scanState === 'busy', scanned = scanState === 'done';
  // Website learning runs on the backend later; for now the scan is simulated.
  const scan = () => { setScanState('busy'); later(() => setScanState('done'), 2300); };
  const langs = SU_LANGS.map((x) => {
    const on = langList.includes(x);
    return { name: x, ...chip(on), pick: () => setLangList(on ? langList.filter((y) => y !== x) : [...langList, x]) };
  });
  const plans = SU_PLANS.map((x) => ({ name: x[0], price: x[1], sub: x[2], tag: x[3] || 'PLAN', lift: plan === x[0] ? 'translateY(-4px)' : 'none', ...pick(plan === x[0]), pick: () => setPlan(x[0]) }));
  const toggleTerms = (e: ChangeEvent<HTMLInputElement>) => { setV((old) => ({ ...old, terms: e.target.checked })); setErr(''); };

  return (
    <div className="page-dark" style={{ position: "relative", overflow: "hidden", minHeight: "100vh", background: "#070B1E", color: "#FFFFFF", fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", backgroundImage: "radial-gradient(#1A2150 1px, transparent 1px)", backgroundSize: "26px 26px" }}>
      <div className="su-blob" style={{ width: "420px", height: "420px", left: "-120px", top: "-100px", background: "#1E3A8A" }}></div>
      <div className="su-blob" style={{ width: "360px", height: "360px", right: "-80px", bottom: "-60px", background: "#B45309", animationDelay: "-5s", opacity: "0.35" }}></div>
      <div className="su-blob" style={{ width: "300px", height: "300px", left: "45%", top: "30%", background: "#047857", animationDelay: "-9s", opacity: "0.3" }}></div>
    
      <div style={{ position: "relative", maxWidth: "1240px", margin: "0 auto", padding: "24px", display: "flex", flexDirection: "column", gap: "28px", boxSizing: "border-box" }}>
        <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
          <a href="/" style={{ display: "flex", alignItems: "center", gap: "12px", textDecoration: "none" }}>
            <svg viewBox="0 0 64 64" width="48" height="48" role="img" aria-label="PicAssist home"><path d="M32 6 C50 6 58 14 58 30 C58 46 50 54 32 54 C28 54 24.5 53.6 21.5 52.8 L10 58.5 L12.5 47.5 C8 43 6 37.5 6 30 C6 14 14 6 32 6 Z" fill="#FFFFFF"></path><path d="M31 16 C32.4 25.6 34.4 27.6 44 29 C34.4 30.4 32.4 32.4 31 42 C29.6 32.4 27.6 30.4 18 29 C27.6 27.6 29.6 25.6 31 16 Z" fill="#0E9F6E"></path><path d="M44 13 C44.5 16.5 45.5 17.5 49 18 C45.5 18.5 44.5 19.5 44 23 C43.5 19.5 42.5 18.5 39 18 C42.5 17.5 43.5 16.5 44 13 Z" fill="#F5A524"></path></svg>
            <span style={{ fontSize: "30px", fontWeight: "800", letterSpacing: "-0.035em", color: "#FFFFFF" }}>P<span style={{ position: "relative", display: "inline-block" }}>ı<span style={{ position: "absolute", left: "50%", top: "0.2em", width: "0.17em", height: "0.17em", marginLeft: "-0.085em", borderRadius: "50%", background: "#F5A524" }}></span></span>c<span style={{ color: "#6EE7B7" }}>Assist</span></span>
          </a>
          <span style={{ fontSize: "14px", color: "#B8BDD9" }}>Already have an account? <a href="/login" style={{ fontWeight: "700" }}>Log in</a></span>
        </header>
    
        <div style={{ display: "flex", flexWrap: "wrap", gap: "28px", alignItems: "stretch" }}>
          <aside style={{ flex: "1 1 320px", maxWidth: "400px", minWidth: "0", position: "relative", overflow: "hidden", background: "rgba(20,27,58,0.7)", border: "1px solid #2B3463", borderRadius: "28px", padding: "32px 28px", display: "flex", flexDirection: "column", gap: "26px", boxSizing: "border-box" }}>
            <div className="su-orbit" style={{ position: "absolute", right: "-150px", bottom: "-150px", width: "380px", height: "380px", borderRadius: "50%", border: "1.5px dashed #2B3463" }}><span style={{ position: "absolute", top: "50%", left: "-6px", width: "12px", height: "12px", borderRadius: "50%", background: "#F5A524" }}></span></div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <p style={{ margin: "0", fontSize: "13px", fontWeight: "700", letterSpacing: "0.14em", textTransform: "uppercase", color: "#F5A524" }}>14-day free trial</p>
              <h1 style={{ margin: "0", fontSize: "32px", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>Your AI receptionist is <span style={{ fontStyle: "italic", color: "#F5A524" }}>5 steps away.</span></h1>
              <p style={{ margin: "0", fontSize: "14.5px", lineHeight: "1.55", color: "#B8BDD9" }}>No card needed. Most businesses go live in about 30 minutes.</p>
            </div>
            <ol style={{ margin: "0", padding: "0", listStyle: "none", display: "flex", flexDirection: "column", gap: "0" }}>
              {steps.map((s, idx_s) => (<Fragment key={idx_s}>
                <li style={{ display: "flex", gap: "14px", alignItems: "stretch" }}>
                  <span style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <span className={s.pulse} style={{ width: "34px", height: "34px", flex: "none", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "13px", fontWeight: "800", background: s.dotBg, color: s.dotColor, border: `1.5px solid ${s.dotBorder}`, transition: "background 0.4s, color 0.4s" }}>{s.mark}</span>
                    <span style={{ width: "2px", flex: "1", minHeight: "18px", background: s.line, transition: "background 0.4s", opacity: s.lineOp }}></span>
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: "2px", padding: "5px 0 18px" }}><strong style={{ fontSize: "15px", color: s.titleColor }}>{s.title}</strong><span style={{ fontSize: "12.5px", color: "#8C92B5" }}>{s.sub}</span></span>
                </li>
              </Fragment>))}
            </ol>
            <div style={{ position: "relative", display: "flex", alignItems: "flex-end", gap: "10px", marginTop: "auto" }}>
              <div className="su-float" style={{ flex: "none" }}><Pia mood={piaMood} size={110} /></div>
              <div style={{ background: "#FFFFFF", color: "#0B1028", borderRadius: "16px 16px 16px 4px", padding: "12px 14px", fontSize: "13.5px", lineHeight: "1.45", marginBottom: "30px" }}>{piaTip}</div>
            </div>
          </aside>
    
          <main style={{ flex: "999 1 560px", minWidth: "0", background: "rgba(13,19,48,0.82)", border: "1px solid #2B3463", borderRadius: "28px", padding: "36px 36px 30px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "24px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#8C92B5" }}><span>Step {stepNo} of 5</span><span>{pct}% complete</span></div>
              <div style={{ height: "6px", borderRadius: "999px", background: "#1A2150", overflow: "hidden" }}><div style={{ height: "100%", width: `${pct}%`, borderRadius: "999px", background: "#F5A524", transition: "width 0.6s cubic-bezier(.2,.8,.2,1)" }}></div></div>
            </div>
    
            {show1 && (<>
              <form className="su-step" onSubmit={next} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div><h2 style={{ margin: "0 0 6px", fontSize: "28px", fontWeight: "800", letterSpacing: "-0.02em" }}>Create your account</h2><p style={{ margin: "0", fontSize: "15px", color: "#B8BDD9" }}>This is how you'll log in to your PicAssist dashboard.</p></div>
                {google ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", background: "rgba(52,211,153,0.1)", border: "1px solid #34D399", borderRadius: "14px", padding: "12px 14px" }}>
                    {google.profile.picture ? <img src={google.profile.picture} alt="" width={36} height={36} referrerPolicy="no-referrer" style={{ borderRadius: "50%" }} /> : <span style={{ width: 36, height: 36, borderRadius: "50%", background: "#34D399", color: "#0B1028", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>{(google.profile.name || google.profile.email)[0].toUpperCase()}</span>}
                    <span style={{ flex: 1, minWidth: 0, fontSize: "14px", lineHeight: 1.4 }}><strong style={{ display: "block" }}>Signed in with Google</strong><span style={{ color: "#B8BDD9", overflowWrap: "anywhere" }}>{google.profile.email}</span></span>
                    <button type="button" onClick={dropGoogle} style={{ background: "none", border: "none", color: "#F5A524", fontFamily: "inherit", fontWeight: 700, fontSize: "13px", cursor: "pointer" }}>Change</button>
                  </div>
                ) : <GoogleButton onCredential={onGoogle} text="signup_with" />}
                <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "12.5px", color: "#6B7299" }}><span style={{ flex: "1", height: "1px", background: "#2B3463" }}></span>{google ? "add your mobile number" : "or with email"}<span style={{ flex: "1", height: "1px", background: "#2B3463" }}></span></div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Full name<input className="su-in" type="text" value={v.name} onChange={set.name} placeholder="e.g. Priya Sharma" /></label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Work email<input className="su-in" type="email" value={v.email} onChange={set.email} readOnly={!!google} placeholder="you@business.com" /></label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Mobile number<span style={{ display: "flex", gap: "8px" }}><span className="su-in" style={{ width: "auto", flex: "none", color: "#B8BDD9" }}>+91</span><input className="su-in" type="tel" value={v.phone} onChange={set.phone} placeholder="98xxx xxxxx" /></span></label>
                  {!google && (<label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Password<input className="su-in" type="password" value={v.pass} onChange={set.pass} placeholder="At least 8 characters" /><span style={{ display: "flex", gap: "4px" }}><span style={{ flex: "1", height: "4px", borderRadius: "4px", background: pw.c1, transition: "background 0.3s" }}></span><span style={{ flex: "1", height: "4px", borderRadius: "4px", background: pw.c2, transition: "background 0.3s" }}></span><span style={{ flex: "1", height: "4px", borderRadius: "4px", background: pw.c3, transition: "background 0.3s" }}></span></span><span style={{ fontSize: "12px", fontWeight: "500", color: "#8C92B5" }}>{pw.label}</span></label>)}
                </div>
                {err && (<><p className="su-shake" role="alert" style={{ margin: "0", fontSize: "14px", fontWeight: "600", color: "#FCA5A5" }}>{err}</p></>)}
                <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="submit" style={{ background: "#F5A524", color: "#0B1028", border: "none", borderRadius: "999px", padding: "15px 30px", fontFamily: "inherit", fontSize: "16px", fontWeight: "800", cursor: "pointer" }}>Continue</button></div>
              </form>
            </>)}
    
            {show2 && (<>
              <form className="su-step" onSubmit={next} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div><h2 style={{ margin: "0 0 6px", fontSize: "28px", fontWeight: "800", letterSpacing: "-0.02em" }}>Tell us about your business</h2><p style={{ margin: "0", fontSize: "15px", color: "#B8BDD9" }}>Pia loads a ready-made setup for your industry.</p></div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Business name<input className="su-in" type="text" value={v.biz} onChange={set.biz} placeholder="e.g. Smile Line Dental" /></label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>City<input className="su-in" type="text" value={v.city} onChange={set.city} placeholder="e.g. Pune" /></label>
                </div>
                <span style={{ fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Industry</span>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: "10px" }}>
                  {inds.map((it, idx_it) => (<Fragment key={idx_it}>
                    <button type="button" className="su-tile" onClick={it.pick} aria-pressed={it.pressed} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "8px", padding: "14px", borderRadius: "16px", border: `1.5px solid ${it.border}`, background: it.bg, color: "#FFFFFF", fontFamily: "inherit", fontSize: "14px", fontWeight: "700", textAlign: "left", cursor: "pointer", transition: "all 0.25s" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={it.ic} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={it.icon}></path></svg>{it.name}</button>
                  </Fragment>))}
                </div>
                {isOther && (<>
                  <label className="su-step" style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>What kind of business is it?<input className="su-in" type="text" value={v.otherInd} onChange={set.otherInd} placeholder="e.g. CA firm, pet grooming, travel agency" /></label>
                </>)}
                <span style={{ fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Team size</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {teams.map((t, idx_t) => (<Fragment key={idx_t}>
                    <button type="button" onClick={t.pick} aria-pressed={t.pressed} style={{ borderRadius: "999px", padding: "10px 18px", border: `1.5px solid ${t.border}`, background: t.bg, color: t.color, fontFamily: "inherit", fontSize: "14px", fontWeight: "700", cursor: "pointer", transition: "all 0.25s" }}>{t.name}</button>
                  </Fragment>))}
                </div>
                {err && (<><p className="su-shake" role="alert" style={{ margin: "0", fontSize: "14px", fontWeight: "600", color: "#FCA5A5" }}>{err}</p></>)}
                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}><button type="button" onClick={back} style={{ background: "none", border: "1.5px solid #3A4478", color: "#FFFFFF", borderRadius: "999px", padding: "14px 24px", fontFamily: "inherit", fontSize: "15px", fontWeight: "700", cursor: "pointer" }}>Back</button><button type="submit" style={{ background: "#F5A524", color: "#0B1028", border: "none", borderRadius: "999px", padding: "15px 30px", fontFamily: "inherit", fontSize: "16px", fontWeight: "800", cursor: "pointer" }}>Continue</button></div>
              </form>
            </>)}
    
            {show3 && (<>
              <form className="su-step" onSubmit={next} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div><h2 style={{ margin: "0 0 6px", fontSize: "28px", fontWeight: "800", letterSpacing: "-0.02em" }}>Connect your WhatsApp</h2><p style={{ margin: "0", fontSize: "15px", color: "#B8BDD9" }}>Through Meta's official signup. Your customers keep messaging the same number.</p></div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px" }}>
                  {numOpts.map((o, idx_o) => (<Fragment key={idx_o}>
                    <button type="button" onClick={o.pick} aria-pressed={o.pressed} style={{ display: "flex", flexDirection: "column", gap: "6px", padding: "18px", borderRadius: "18px", border: `1.5px solid ${o.border}`, background: o.bg, color: "#FFFFFF", fontFamily: "inherit", textAlign: "left", cursor: "pointer", transition: "all 0.25s" }}><strong style={{ fontSize: "15.5px" }}>{o.title}</strong><span style={{ fontSize: "13.5px", lineHeight: "1.5", color: "#B8BDD9" }}>{o.sub}</span></button>
                  </Fragment>))}
                </div>
                <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>WhatsApp Business number<span style={{ display: "flex", gap: "8px" }}><span className="su-in" style={{ width: "auto", flex: "none", color: "#B8BDD9" }}>+91</span><input className="su-in" type="tel" value={v.wa} onChange={set.wa} placeholder="Number your customers message" /></span></label>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16px", background: "rgba(255,255,255,0.04)", border: "1px dashed #3A4478", borderRadius: "18px", padding: "18px" }}>
                  {connIdle && (<><button type="button" onClick={connect} style={{ display: "flex", alignItems: "center", gap: "10px", background: "#1877F2", color: "#FFFFFF", border: "none", borderRadius: "12px", padding: "14px 20px", fontFamily: "inherit", fontSize: "15px", fontWeight: "700", cursor: "pointer" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M15 3h-2a4 4 0 0 0-4 4v3H7v3h2v8h3v-8h2.5l.5-3h-3V7a1 1 0 0 1 1-1h2z"></path></svg>Connect with Facebook</button><span style={{ fontSize: "13.5px", color: "#8C92B5" }}>Opens Meta's secure window</span></>)}
                  {connBusy && (<><span className="su-spin" style={{ width: "26px", height: "26px", borderRadius: "50%", border: "3px solid #2B3463", borderTopColor: "#F5A524" }}></span><span style={{ fontSize: "15px", fontWeight: "600" }}>Connecting to WhatsApp Business Platform…</span></>)}
                  {connDone && (<><span className="su-step" style={{ width: "34px", height: "34px", borderRadius: "50%", background: "#34D399", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0B1028" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg></span><span className="su-step" style={{ display: "flex", flexDirection: "column" }}><strong style={{ fontSize: "15px" }}>Number connected</strong><span style={{ fontSize: "13px", color: "#A7F3D0" }}>Pia can now reply on this number</span></span></>)}
                </div>
                {err && (<><p className="su-shake" role="alert" style={{ margin: "0", fontSize: "14px", fontWeight: "600", color: "#FCA5A5" }}>{err}</p></>)}
                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}><button type="button" onClick={back} style={{ background: "none", border: "1.5px solid #3A4478", color: "#FFFFFF", borderRadius: "999px", padding: "14px 24px", fontFamily: "inherit", fontSize: "15px", fontWeight: "700", cursor: "pointer" }}>Back</button><span style={{ display: "flex", alignItems: "center", gap: "14px" }}><button type="button" onClick={skip} style={{ background: "none", border: "none", color: "#B8BDD9", fontFamily: "inherit", fontSize: "14px", fontWeight: "600", cursor: "pointer", textDecoration: "underline" }}>Do this later</button><button type="submit" style={{ background: "#F5A524", color: "#0B1028", border: "none", borderRadius: "999px", padding: "15px 30px", fontFamily: "inherit", fontSize: "16px", fontWeight: "800", cursor: "pointer" }}>Continue</button></span></div>
              </form>
            </>)}
    
            {show4 && (<>
              <form className="su-step" onSubmit={next} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div><h2 style={{ margin: "0 0 6px", fontSize: "28px", fontWeight: "800", letterSpacing: "-0.02em" }}>Teach Pia about you</h2><p style={{ margin: "0", fontSize: "15px", color: "#B8BDD9" }}>Paste your website and Pia learns your services, prices and timings. You can edit everything later.</p></div>
                <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Website or Google Maps link (optional)<span style={{ display: "flex", gap: "8px" }}><input className="su-in" type="url" value={v.site} onChange={set.site} placeholder="https://yourbusiness.com" /><button type="button" onClick={scan} style={{ flex: "none", background: "#141B3A", border: "1.5px solid #F5A524", color: "#F5A524", borderRadius: "14px", padding: "0 18px", fontFamily: "inherit", fontSize: "14px", fontWeight: "800", cursor: "pointer" }}>Scan</button></span></label>
                {scanning && (<>
                  <div className="su-step" style={{ display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ height: "8px", borderRadius: "999px", background: "#1A2150", overflow: "hidden" }}><div className="su-scan" style={{ height: "100%", background: "#34D399", borderRadius: "999px" }}></div></div><span style={{ fontSize: "13.5px", color: "#A7F3D0" }}>Reading pages, services and prices…</span></div>
                </>)}
                {scanned && (<>
                  <div className="su-step" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }}>
                    <div style={{ background: "rgba(52,211,153,0.08)", border: "1px solid #1F6F55", borderRadius: "14px", padding: "14px" }}><strong style={{ display: "block", fontSize: "22px", color: "#34D399" }}>12</strong><span style={{ fontSize: "12.5px", color: "#B8BDD9" }}>services found</span></div>
                    <div style={{ background: "rgba(52,211,153,0.08)", border: "1px solid #1F6F55", borderRadius: "14px", padding: "14px" }}><strong style={{ display: "block", fontSize: "22px", color: "#34D399" }}>9</strong><span style={{ fontSize: "12.5px", color: "#B8BDD9" }}>prices found</span></div>
                    <div style={{ background: "rgba(52,211,153,0.08)", border: "1px solid #1F6F55", borderRadius: "14px", padding: "14px" }}><strong style={{ display: "block", fontSize: "22px", color: "#34D399" }}>7</strong><span style={{ fontSize: "12.5px", color: "#B8BDD9" }}>FAQs drafted</span></div>
                  </div>
                </>)}
                <span style={{ fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Languages Pia should reply in</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {langs.map((l, idx_l) => (<Fragment key={idx_l}>
                    <button type="button" onClick={l.pick} aria-pressed={l.pressed} style={{ borderRadius: "999px", padding: "9px 16px", border: `1.5px solid ${l.border}`, background: l.bg, color: l.color, fontFamily: "inherit", fontSize: "14px", fontWeight: "700", cursor: "pointer", transition: "all 0.25s" }}>{l.name}</button>
                  </Fragment>))}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Opens at<input className="su-in" type="time" value={v.open} onChange={set.open} /></label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "13.5px", fontWeight: "600", color: "#D6D9EE" }}>Closes at<input className="su-in" type="time" value={v.close} onChange={set.close} /></label>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}><button type="button" onClick={back} style={{ background: "none", border: "1.5px solid #3A4478", color: "#FFFFFF", borderRadius: "999px", padding: "14px 24px", fontFamily: "inherit", fontSize: "15px", fontWeight: "700", cursor: "pointer" }}>Back</button><button type="submit" style={{ background: "#F5A524", color: "#0B1028", border: "none", borderRadius: "999px", padding: "15px 30px", fontFamily: "inherit", fontSize: "16px", fontWeight: "800", cursor: "pointer" }}>Continue</button></div>
              </form>
            </>)}
    
            {show5 && (<>
              <form className="su-step" onSubmit={next} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div><h2 style={{ margin: "0 0 6px", fontSize: "28px", fontWeight: "800", letterSpacing: "-0.02em" }}>Pick a plan for after your trial</h2><p style={{ margin: "0", fontSize: "15px", color: "#B8BDD9" }}>You won't be charged now. Your trial includes everything in Growth for 14 days.</p></div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
                  {plans.map((p, idx_p) => (<Fragment key={idx_p}>
                    <button type="button" onClick={p.pick} aria-pressed={p.pressed} style={{ position: "relative", display: "flex", flexDirection: "column", gap: "6px", padding: "20px 18px", borderRadius: "20px", border: `1.5px solid ${p.border}`, background: p.bg, color: "#FFFFFF", fontFamily: "inherit", textAlign: "left", cursor: "pointer", transition: "all 0.25s", transform: p.lift }}><span style={{ fontSize: "12px", fontWeight: "800", letterSpacing: "0.1em", color: "#F5A524" }}>{p.tag}</span><strong style={{ fontSize: "18px" }}>{p.name}</strong><span><strong style={{ fontSize: "26px", letterSpacing: "-0.02em" }}>{p.price}</strong><span style={{ fontSize: "13px", color: "#8C92B5" }}> / month</span></span><span style={{ fontSize: "13px", lineHeight: "1.5", color: "#B8BDD9" }}>{p.sub}</span></button>
                  </Fragment>))}
                </div>
                <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "13.5px", lineHeight: "1.5", color: "#B8BDD9" }}><input type="checkbox" checked={v.terms} onChange={toggleTerms} style={{ accentColor: "#F5A524", width: "18px", height: "18px", margin: "1px 0 0", flex: "none" }} />I agree to the Terms of Service and Privacy Policy, and to receive setup messages on WhatsApp.</label>
                {err && (<><p className="su-shake" role="alert" style={{ margin: "0", fontSize: "14px", fontWeight: "600", color: "#FCA5A5" }}>{err}</p></>)}
                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}><button type="button" onClick={back} style={{ background: "none", border: "1.5px solid #3A4478", color: "#FFFFFF", borderRadius: "999px", padding: "14px 24px", fontFamily: "inherit", fontSize: "15px", fontWeight: "700", cursor: "pointer" }}>Back</button><button type="submit" className="su-pulse" style={{ background: "#F5A524", color: "#0B1028", border: "none", borderRadius: "999px", padding: "15px 30px", fontFamily: "inherit", fontSize: "16px", fontWeight: "800", cursor: "pointer" }} disabled={submitting}>{submitting ? 'Launching…' : 'Launch my assistant'}</button></div>
              </form>
            </>)}
    
            {showDone && (<>
              <div className="su-step" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: "16px", padding: "20px 0" }}>
                <div style={{ position: "relative", width: "220px", height: "230px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span className="su-ring" style={{ position: "absolute", width: "180px", height: "180px", borderRadius: "50%", border: "2px solid #F5A524" }}></span>
                  <span className="su-ring" style={{ position: "absolute", width: "180px", height: "180px", borderRadius: "50%", border: "2px solid #34D399", animationDelay: "1.2s" }}></span>
                  <div className="su-float"><Pia mood="booked" size={190} /></div>
                </div>
                <h2 style={{ margin: "0", fontSize: "34px", fontWeight: "800", letterSpacing: "-0.03em" }}>You're live, {firstName}!</h2>
                <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.6", color: "#B8BDD9", maxWidth: "480px" }}>Your 14-day free trial has started. Send a WhatsApp message to your business number and watch Pia reply.</p>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "12px", marginTop: "6px" }}><a href={dashboardUrl} style={{ background: "#F5A524", color: "#0B1028", textDecoration: "none", fontWeight: "800", padding: "15px 28px", borderRadius: "999px" }}>Go to my dashboard</a><a href="/" style={{ border: "1.5px solid #3A4478", color: "#FFFFFF", textDecoration: "none", fontWeight: "700", padding: "15px 24px", borderRadius: "999px" }}>Back to website</a></div>
              </div>
            </>)}
          </main>
        </div>
      </div>
    </div>
  );
}
