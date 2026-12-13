'use client';

import { useState, type FormEvent } from 'react';
import Pia from '../Pia';
import { postJson } from '@/lib/api';

/** Contact form. Posts to the Laravel API (POST /api/v1/enquiries). */
export default function ContactSection() {
  const [cDone, setDone] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const cOpen = !cDone;

  const cSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSending(true);
    setError('');
    const res = await postJson('/enquiries', {
      name: f.get('name'),
      business_name: f.get('business_name'),
      whatsapp: f.get('whatsapp'),
      email: f.get('email') || null,
      business_type: f.get('business_type'),
      city: f.get('city') || null,
      daily_messages: f.get('daily_messages') || null,
      message: f.get('message') || null,
      consent: f.get('consent') === '1',
    });
    setSending(false);
    if (res.ok) setDone(true);
    else setError(res.error);
  };
  const cReset = () => setDone(false);

  return (
      <section id="contact" style={{ padding: "0 24px 96px" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", background: "#FFFFFF", border: "1px solid #EADFCB", borderRadius: "32px", overflow: "hidden", display: "flex", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 380px", minWidth: "0", background: "#0B1028", color: "#FFFFFF", padding: "48px 40px", display: "flex", flexDirection: "column", gap: "22px", position: "relative", overflow: "hidden", boxSizing: "border-box" }}>
            <div className="pa-orbit" style={{ position: "absolute", right: "-120px", bottom: "-120px", width: "360px", height: "360px", borderRadius: "50%", border: "1.5px dashed #2B3463" }}></div>
            <p style={{ margin: "0", fontSize: "14px", fontWeight: "700", letterSpacing: "0.12em", textTransform: "uppercase", color: "#F5A524" }}>Contact us</p>
            <h2 style={{ margin: "0", fontSize: "42px", lineHeight: "1.08", fontWeight: "800", letterSpacing: "-0.03em" }}>Let's set up Pia for <span style={{ fontStyle: "italic", color: "#F5A524" }}>your business.</span></h2>
            <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.6", color: "#C9CDE6" }}>Tell us a little about your business. We'll reply within one working day with a demo slot and a setup plan.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: "14px", fontSize: "15px" }}>
              <span style={{ display: "flex", alignItems: "center", gap: "12px" }}><span style={{ width: "40px", height: "40px", borderRadius: "12px", background: "#141B3A", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#34D399" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z"></path></svg></span><span style={{ display: "flex", flexDirection: "column", gap: "2px" }}><span style={{ fontSize: "12.5px", color: "#8C92B5" }}>Call or WhatsApp</span><span><a href="tel:+917978742766" style={{ color: "#FFFFFF", textDecoration: "none", fontWeight: 600 }}>+91 79787 42766</a>, <a href="tel:+919861214269" style={{ color: "#FFFFFF", textDecoration: "none", fontWeight: 600 }}>+91 98612 14269</a></span></span></span>
              <span style={{ display: "flex", alignItems: "center", gap: "12px" }}><span style={{ width: "40px", height: "40px", borderRadius: "12px", background: "#141B3A", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F5A524" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M3 7l9 6 9-6"></path></svg></span><span style={{ display: "flex", flexDirection: "column", gap: "2px" }}><span style={{ fontSize: "12.5px", color: "#8C92B5" }}>Email</span><a href="mailto:info@picassist.in" style={{ color: "#FFFFFF", textDecoration: "none", fontWeight: 600 }}>info@picassist.in</a></span></span>
            </div>
            <div className="pa-float" style={{ alignSelf: "flex-start", marginTop: "auto", position: "relative" }}><Pia mood="wave" size={150} /></div>
          </div>
    
          <div style={{ flex: "1 1 520px", minWidth: "0", padding: "48px 40px", boxSizing: "border-box" }}>
            {cOpen && (<>
              <form onSubmit={cSubmit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "18px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "14px", fontWeight: "700" }}>Your name<input type="text" required name="name" placeholder="Full name" style={{ border: "1.5px solid #E2D6BF", background: "#FFF8EE", borderRadius: "12px", padding: "13px 14px", fontFamily: "inherit", fontSize: "15px", fontWeight: "400", color: "#0B1028" }} /></label>
                <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "14px", fontWeight: "700" }}>Business name<input type="text" required name="business_name" placeholder="e.g. Smile Line Dental" style={{ border: "1.5px solid #E2D6BF", background: "#FFF8EE", borderRadius: "12px", padding: "13px 14px", fontFamily: "inherit", fontSize: "15px", fontWeight: "400", color: "#0B1028" }} /></label>
                <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "14px", fontWeight: "700" }}>WhatsApp number<input type="tel" required name="whatsapp" placeholder="+91 98xxx xxxxx" style={{ border: "1.5px solid #E2D6BF", background: "#FFF8EE", borderRadius: "12px", padding: "13px 14px", fontFamily: "inherit", fontSize: "15px", fontWeight: "400", color: "#0B1028" }} /></label>
                <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "14px", fontWeight: "700" }}>Email<input type="email" name="email" placeholder="you@business.com" style={{ border: "1.5px solid #E2D6BF", background: "#FFF8EE", borderRadius: "12px", padding: "13px 14px", fontFamily: "inherit", fontSize: "15px", fontWeight: "400", color: "#0B1028" }} /></label>
                <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "14px", fontWeight: "700" }}>Business type<select name="business_type" required defaultValue="" style={{ border: "1.5px solid #E2D6BF", background: "#FFF8EE", borderRadius: "12px", padding: "13px 14px", fontFamily: "inherit", fontSize: "15px", fontWeight: "400", color: "#0B1028" }}><option value="">Choose one</option><option value="clinic">Clinic or dentist</option><option value="salon">Salon or spa</option><option value="gym">Gym or yoga studio</option><option value="coaching">Coaching class</option><option value="real_estate">Real estate</option><option value="restaurant">Restaurant or cafe</option><option value="home_services">Home services</option><option value="garage">Garage</option><option value="other">Other</option></select></label>
                <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "14px", fontWeight: "700" }}>City<input type="text" name="city" placeholder="e.g. Pune" style={{ border: "1.5px solid #E2D6BF", background: "#FFF8EE", borderRadius: "12px", padding: "13px 14px", fontFamily: "inherit", fontSize: "15px", fontWeight: "400", color: "#0B1028" }} /></label>
                <label style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: "7px", fontSize: "14px", fontWeight: "700" }}>How many WhatsApp messages do you get a day?
                  <span style={{ display: "flex", flexWrap: "wrap", gap: "8px", fontWeight: "600" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "6px", border: "1.5px solid #E2D6BF", borderRadius: "999px", padding: "9px 14px", fontSize: "14px" }}><input type="radio" name="daily_messages" value="under_20" style={{ accentColor: "#0B1028", margin: "0" }} />Under 20</span>
                    <span style={{ display: "flex", alignItems: "center", gap: "6px", border: "1.5px solid #E2D6BF", borderRadius: "999px", padding: "9px 14px", fontSize: "14px" }}><input type="radio" name="daily_messages" value="20_100" style={{ accentColor: "#0B1028", margin: "0" }} />20 to 100</span>
                    <span style={{ display: "flex", alignItems: "center", gap: "6px", border: "1.5px solid #E2D6BF", borderRadius: "999px", padding: "9px 14px", fontSize: "14px" }}><input type="radio" name="daily_messages" value="100_plus" style={{ accentColor: "#0B1028", margin: "0" }} />100 or more</span>
                  </span>
                </label>
                <label style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: "7px", fontSize: "14px", fontWeight: "700" }}>Message<textarea name="message" rows={4} placeholder="What should Pia help with? Bookings, enquiries, payments..." style={{ border: "1.5px solid #E2D6BF", background: "#FFF8EE", borderRadius: "12px", padding: "13px 14px", fontFamily: "inherit", fontSize: "15px", fontWeight: "400", color: "#0B1028", resize: "vertical" }}></textarea></label>
                <label style={{ gridColumn: "1 / -1", display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "13.5px", lineHeight: "1.5", color: "#4B5170" }}><input type="checkbox" name="consent" value="1" required style={{ accentColor: "#0B1028", width: "18px", height: "18px", margin: "1px 0 0", flex: "none" }} />I agree to be contacted by PicAssist on WhatsApp, phone or email about this enquiry.</label>
                {error && (<p role="alert" style={{ gridColumn: "1 / -1", margin: 0, fontSize: "14px", fontWeight: 600, color: "#B91C1C" }}>{error}</p>)}
                <div style={{ gridColumn: "1 / -1", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16px" }}>
                  <button type="submit" style={{ background: "#F5A524", color: "#0B1028", border: "none", borderRadius: "999px", padding: "16px 28px", fontFamily: "inherit", fontSize: "16px", fontWeight: "800", cursor: "pointer" }} disabled={sending}>{sending ? 'Sending…' : 'Send enquiry'}</button>
                  <span style={{ fontSize: "13.5px", color: "#4B5170" }}>Or message us on WhatsApp for a faster reply.</span>
                </div>
              </form>
            </>)}
            {cDone && (<>
              <div className="pa-panel" style={{ minHeight: "460px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "14px", textAlign: "center" }}>
                <Pia mood="booked" size={170} />
                <h3 style={{ margin: "0", fontSize: "30px", fontWeight: "800", letterSpacing: "-0.02em" }}>Thank you! Pia has passed it on.</h3>
                <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.6", color: "#4B5170", maxWidth: "420px" }}>Our team will message you on WhatsApp within one working day with a demo slot.</p>
                <button type="button" onClick={cReset} style={{ background: "none", border: "1.5px solid #0B1028", color: "#0B1028", borderRadius: "999px", padding: "12px 22px", fontFamily: "inherit", fontSize: "15px", fontWeight: "700", cursor: "pointer" }}>Send another enquiry</button>
              </div>
            </>)}
          </div>
        </div>
      </section>
  );
}
