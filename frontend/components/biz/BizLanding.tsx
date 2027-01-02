'use client';

import { useEffect, useRef, useState } from 'react';

const FEATURES = [
  { icon: '📅', title: 'Bookings on WhatsApp, 24×7', text: 'Customers pick a service, a day and a free time right inside WhatsApp. The bot only offers times that are really free, holds the chosen slot for 5 minutes while they confirm, and sends a booking ID.' },
  { icon: '🗓️', title: 'A calendar that fills itself', text: 'Every booking lands in a day, week or agenda view, lane by lane for each doctor, trainer or stylist. Working hours, breaks, holidays and time off are respected, so two people can never get the same slot.' },
  { icon: '⏰', title: 'Automatic reminders', text: 'A reminder goes out 24 hours and 2 hours before each visit, a thank-you and review request after it, and a friendly rebooking offer after a no-show. Reschedules update the reminders by themselves.' },
  { icon: '🎯', title: 'Lead pipeline', text: 'Every enquiry becomes a lead with its source (WhatsApp, ad, walk-in, call). Leads move from New to Engaged, Qualified and Booked on their own, and you can drag them on the board or mark them lost with a reason.' },
  { icon: '👋', title: 'Follow-up nudges', text: 'If someone stops replying halfway, PicAssist nudges them after 2 hours, 1 day and 3 days. The nudges stop the moment they reply, book or say STOP.' },
  { icon: '💬', title: 'Shared inbox with human takeover', text: 'See every WhatsApp chat in one inbox. When a customer asks for a person, the bot hands over and alerts you. Take over any chat and the bot stays quiet until you hand it back.' },
  { icon: '🔐', title: 'Team logins and roles', text: 'Give your staff their own login. Admins set everything up, receptionists handle the inbox, leads and calendar, and staff see only their own schedule and check-ins.' },
  { icon: '🌙', title: 'Polite by design', text: 'Quiet hours keep messages away at night, STOP and START are honoured straight away, and messages only go to people who have agreed to hear from you.' },
];

const STEPS = [
  { n: '1', title: 'Create your account', text: 'Sign up in a minute with your business name and type. Your 14-day trial starts straight away.' },
  { n: '2', title: 'Add services and staff', text: 'Set your services, prices, durations and working hours. Clinic, coaching and real-estate setups come ready-made.' },
  { n: '3', title: 'Connect WhatsApp', text: 'Our team connects your WhatsApp number. From then on the bot answers, books and follows up for you.' },
];

const TYPES = [
  ['🩺', 'Clinics', 'Doctors, dentists, physios'], ['🎓', 'Coaching', 'Counselling and demo classes'], ['🏠', 'Real estate', 'Site visits and enquiries'],
  ['💇', 'Salons and spas', 'Slots by stylist'], ['🏋️', 'Gyms', 'Trials and memberships'], ['🧺', 'Shops', 'Laundry, grocery, vegetables'],
];

const FAQ = [
  ['Do my customers need to install anything?', 'No. They chat with your business on WhatsApp, the app they already use every day.'],
  ['How do I connect my WhatsApp number?', 'After you sign up, the PicAssist team contacts you and connects your number. Until then you can set up services, staff and automation, and add bookings yourself.'],
  ['Can my staff use it?', 'Yes. Add team members from the Team page and give each one a role: admin, receptionist or staff.'],
  ['What happens after the 14-day trial?', 'You choose a plan to keep going. Nothing is charged during the trial and no card is needed to start.'],
  ['Can I still reply to customers myself?', 'Always. Take over any chat from the inbox, reply as yourself, and hand it back to the bot when you are done.'],
];

const WA = 'https://wa.me/917978742766?text=' + encodeURIComponent('Hi, I want to know more about the PicAssist business app');

export default function BizLanding() {
  const [scrolled, setScrolled] = useState(false);
  const vid = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 10);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => { vid.current?.play().catch(() => {}); }, []);

  return (
    <div className="bl-page">
      <header className={`bl-top ${scrolled ? 'on' : ''}`}>
        <div className="bl-wrap bl-top-in">
          <a href="/" className="bl-logo"><img src="/logo.svg" alt="" width={34} height={34} />Pic<i>Assist</i><span>Business app</span></a>
          <nav className="bl-links">
            <a href="#features">Features</a><a href="#how">How it works</a><a href="#faq">FAQ</a>
          </nav>
          <div className="bl-top-cta">
            <a href="/app/login" className="bl-btn ghost">Log in</a>
            <a href="/app/signup" className="bl-btn green">Sign up free</a>
          </div>
        </div>
      </header>

      <section className="bl-hero">
        <div className="bl-wrap bl-hero-in">
          <div className="bl-hero-copy">
            <span className="bl-kicker">✨ New in PicAssist</span>
            <h1>Bookings, leads and follow-ups, <em>handled on WhatsApp</em></h1>
            <p>PicAssist now books appointments, fills your calendar, sends reminders, follows up on every lead and lets your team step in whenever they want. All from the WhatsApp chat your customers already use.</p>
            <div className="bl-hero-cta">
              <a href="/app/signup" className="bl-btn green lg">Sign up free</a>
              <a href="/app/login" className="bl-btn ghost lg">Log in</a>
            </div>
            <div className="bl-trust"><span>14-day free trial</span><span>No card needed</span><span>Set up in minutes</span></div>
          </div>
          <div className="bl-video">
            <video ref={vid} src="/videos/picassist-business-app.mp4" poster="/videos/picassist-business-app.jpg" controls muted loop playsInline preload="metadata" aria-label="Animated video showing the new PicAssist features" />
            <small>▶ 50-second tour: turn the sound on for music</small>
          </div>
        </div>
      </section>

      <section className="bl-sec" id="features">
        <div className="bl-wrap">
          <div className="bl-head"><span className="bl-kicker dark">What’s new</span><h2>Everything a front desk does, on autopilot</h2><p>Eight new features that work together, from the first “Hi” to the thank-you after the visit.</p></div>
          <div className="bl-grid">
            {FEATURES.map((f) => (
              <article key={f.title} className="bl-card"><i>{f.icon}</i><h3>{f.title}</h3><p>{f.text}</p></article>
            ))}
          </div>
        </div>
      </section>

      <section className="bl-sec alt">
        <div className="bl-wrap bl-flow">
          <div>
            <span className="bl-kicker dark">A booking, start to finish</span>
            <h2>What your customer sees</h2>
            <ol className="bl-timeline">
              <li><b>“Hi, need an appointment”</b><span>The bot replies instantly and lists your services.</span></li>
              <li><b>Picks a service, day and time</b><span>Only free times are shown, and the slot is held while they confirm.</span></li>
              <li><b>Gets a booking ID</b><span>The booking appears in your calendar and the lead moves to Booked.</span></li>
              <li><b>Reminded before the visit</b><span>24 hours and 2 hours before, with a reply option to reschedule.</span></li>
              <li><b>Thanked afterwards</b><span>A review request after attending, or a rebooking offer after a no-show.</span></li>
            </ol>
          </div>
          <div className="bl-phone" aria-hidden="true">
            <div className="bl-phone-top"><span>🩺</span><div><b>Care Plus Clinic</b><small>online</small></div></div>
            <div className="bl-chat">
              <p className="o">Hi, need an appointment</p>
              <p className="i">👋 Hi Asha! What would you like to book?<u>General consultation · ₹500</u><u>Dental check-up · ₹700</u></p>
              <p className="o">General consultation</p>
              <p className="i">Free times tomorrow:<u>10:30 am · Dr. Rao</u><u>12:15 pm · Dr. Rao</u></p>
              <p className="o">10:30 am</p>
              <p className="i">✅ <b>Confirmed!</b> Booking ID <b>BK-1042</b>. I’ll remind you before it.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="bl-sec" id="how">
        <div className="bl-wrap">
          <div className="bl-head"><span className="bl-kicker dark">How it works</span><h2>Live in three steps</h2></div>
          <div className="bl-steps">
            {STEPS.map((s) => <div key={s.n} className="bl-step"><span>{s.n}</span><h3>{s.title}</h3><p>{s.text}</p></div>)}
          </div>
          <div className="bl-types">
            {TYPES.map(([i, t, d]) => <div key={t}><i>{i}</i><b>{t}</b><small>{d}</small></div>)}
          </div>
        </div>
      </section>

      <section className="bl-sec alt" id="faq">
        <div className="bl-wrap bl-faq">
          <div className="bl-head left"><span className="bl-kicker dark">FAQ</span><h2>Questions, answered</h2><p>Something else? <a href={WA} target="_blank" rel="noopener noreferrer">WhatsApp us</a> and a real person will reply.</p></div>
          <div>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </div>
      </section>

      <section className="bl-final">
        <div className="bl-wrap bl-final-in">
          <h2>Ready to let WhatsApp run your front desk?</h2>
          <p>Create your business account now, or log in if your team already uses PicAssist.</p>
          <div className="bl-hero-cta center">
            <a href="/app/signup" className="bl-btn green lg">Sign up free</a>
            <a href="/app/login" className="bl-btn ghost lg">Log in</a>
          </div>
        </div>
      </section>

      <footer className="bl-foot"><div className="bl-wrap">© {new Date().getFullYear()} PicSoftware · <a href="/">picassist home</a> · <a href="/demo/whatsapp">Try the WhatsApp demo</a> · <a href={WA} target="_blank" rel="noopener noreferrer">WhatsApp us</a></div></footer>
    </div>
  );
}
