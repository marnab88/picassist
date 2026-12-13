import Pia from '../Pia';

export default function Footer() {
  return (
      <footer style={{ position: "relative", overflow: "hidden", background: "#0B1028", color: "#B8BDD9", padding: "0 24px" }}>
        <div style={{ position: "absolute", left: "50%", top: "-260px", width: "900px", height: "520px", marginLeft: "-450px", borderRadius: "50%", background: "#1A2357", opacity: "0.6" }}></div>
        <svg className="pa-twinkle" style={{ position: "absolute", left: "8%", top: "70px" }} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" fill="#F5A524"></path></svg>
        <svg className="pa-twinkle" style={{ position: "absolute", right: "10%", top: "120px", animationDelay: "0.9s" }} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" fill="#34D399"></path></svg>
        <div style={{ position: "relative", maxWidth: "1200px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "48px", paddingTop: "72px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "32px", background: "#141B3A", border: "1px solid #2B3463", borderRadius: "28px", padding: "28px 36px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "24px", flex: "1 1 480px", minWidth: "0" }}>
              <div className="pa-float" style={{ flex: "none" }}><Pia mood="night" size={130} /></div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <h2 style={{ margin: "0", fontSize: "30px", lineHeight: "1.15", fontWeight: "800", letterSpacing: "-0.02em", color: "#FFFFFF" }}>Got a question at 2 am? <span style={{ color: "#F5A524" }}>So did your customers.</span></h2>
                <p style={{ margin: "0", fontSize: "15.5px", lineHeight: "1.55" }}>Pia answers ours too. Message PicAssist on WhatsApp any time.</p>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
              <a href="https://wa.me/917978742766" target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", gap: "8px", background: "#34D399", color: "#0B1028", textDecoration: "none", fontWeight: "800", padding: "15px 22px", borderRadius: "999px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0B1028" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z"></path></svg>Chat on WhatsApp</a>
              <a href="/signup" style={{ background: "#F5A524", color: "#0B1028", textDecoration: "none", fontWeight: "800", padding: "15px 22px", borderRadius: "999px" }}>Start free trial</a>
            </div>
          </div>
    
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "40px" }}>
            <div style={{ flex: "1 1 280px", maxWidth: "340px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <span style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true"><path d="M32 6 C50 6 58 14 58 30 C58 46 50 54 32 54 C28 54 24.5 53.6 21.5 52.8 L10 58.5 L12.5 47.5 C8 43 6 37.5 6 30 C6 14 14 6 32 6 Z" fill="#FFFFFF"></path><path d="M31 16 C32.4 25.6 34.4 27.6 44 29 C34.4 30.4 32.4 32.4 31 42 C29.6 32.4 27.6 30.4 18 29 C27.6 27.6 29.6 25.6 31 16 Z" fill="#0E9F6E"></path><path d="M44 13 C44.5 16.5 45.5 17.5 49 18 C45.5 18.5 44.5 19.5 44 23 C43.5 19.5 42.5 18.5 39 18 C42.5 17.5 43.5 16.5 44 13 Z" fill="#F5A524"></path></svg>
                <span style={{ fontSize: "36px", fontWeight: "800", letterSpacing: "-0.035em", color: "#FFFFFF" }}>P<span style={{ position: "relative", display: "inline-block" }}>ı<span style={{ position: "absolute", left: "50%", top: "0.2em", width: "0.17em", height: "0.17em", marginLeft: "-0.085em", borderRadius: "50%", background: "#F5A524" }}></span></span>c<span style={{ color: "#6EE7B7" }}>Assist</span></span>
              </span>
              <p style={{ margin: "0", fontSize: "14.5px", lineHeight: "1.6" }}>The 24x7 WhatsApp receptionist for local businesses. Answers, bookings, payments and reviews, on your own number.</p>
              <div style={{ display: "flex", gap: "10px" }}>
                <a href="#" aria-label="Instagram" style={{ width: "42px", height: "42px", borderRadius: "12px", background: "#141B3A", border: "1px solid #2B3463", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><path d="M17.5 6.5h.01"></path></svg></a>
                <a href="#" aria-label="LinkedIn" style={{ width: "42px", height: "42px", borderRadius: "12px", background: "#141B3A", border: "1px solid #2B3463", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"></rect><path d="M8 10v7M8 7h.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"></path></svg></a>
                <a href="#" aria-label="YouTube" style={{ width: "42px", height: "42px", borderRadius: "12px", background: "#141B3A", border: "1px solid #2B3463", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="4"></rect><path d="M10 9.5l5 2.5-5 2.5z"></path></svg></a>
                <a href="#" aria-label="Facebook" style={{ width: "42px", height: "42px", borderRadius: "12px", background: "#141B3A", border: "1px solid #2B3463", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M15 3h-2a4 4 0 0 0-4 4v3H7v3h2v8h3v-8h2.5l.5-3h-3V7a1 1 0 0 1 1-1h2z"></path></svg></a>
              </div>
            </div>
            <div style={{ flex: "2 1 560px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "28px", fontSize: "14.5px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "11px" }}><strong style={{ color: "#F5A524", fontSize: "13px", letterSpacing: "0.1em" }}>PRODUCT</strong><a href="#features" style={{ color: "#D6D9EE", textDecoration: "none" }}>Live demo</a><a href="#pricing" style={{ color: "#D6D9EE", textDecoration: "none" }}>Pricing</a><a href="#" style={{ color: "#D6D9EE", textDecoration: "none" }}>Bookings</a><a href="#" style={{ color: "#D6D9EE", textDecoration: "none" }}>Team inbox</a><a href="#" style={{ color: "#D6D9EE", textDecoration: "none" }}>UPI payments</a></div>
              <div style={{ display: "flex", flexDirection: "column", gap: "11px" }}><strong style={{ color: "#F5A524", fontSize: "13px", letterSpacing: "0.1em" }}>INDUSTRIES</strong><a href="#industries" style={{ color: "#D6D9EE", textDecoration: "none" }}>Clinics</a><a href="#industries" style={{ color: "#D6D9EE", textDecoration: "none" }}>Salons and spas</a><a href="#industries" style={{ color: "#D6D9EE", textDecoration: "none" }}>Gyms</a><a href="#industries" style={{ color: "#D6D9EE", textDecoration: "none" }}>Real estate</a><a href="#industries" style={{ color: "#D6D9EE", textDecoration: "none" }}>All industries</a></div>
              <div style={{ display: "flex", flexDirection: "column", gap: "11px" }}><strong style={{ color: "#F5A524", fontSize: "13px", letterSpacing: "0.1em" }}>CONTACT</strong><a href="mailto:info@picassist.in" style={{ color: "#D6D9EE", textDecoration: "none" }}>info@picassist.in</a><a href="tel:+917978742766" style={{ color: "#D6D9EE", textDecoration: "none" }}>+91 79787 42766</a><a href="tel:+919861214269" style={{ color: "#D6D9EE", textDecoration: "none" }}>+91 98612 14269</a><a href="https://wa.me/917978742766" target="_blank" rel="noopener noreferrer" style={{ color: "#34D399", textDecoration: "none", fontWeight: 700 }}>WhatsApp us</a></div>
          <div style={{ display: "flex", flexDirection: "column", gap: "11px" }}><strong style={{ color: "#F5A524", fontSize: "13px", letterSpacing: "0.1em" }}>COMPANY</strong><a href="#" style={{ color: "#D6D9EE", textDecoration: "none" }}>About</a><a href="#contact" style={{ color: "#D6D9EE", textDecoration: "none" }}>Contact</a><a href="#" style={{ color: "#D6D9EE", textDecoration: "none" }}>Privacy policy</a><a href="#" style={{ color: "#D6D9EE", textDecoration: "none" }}>Terms</a></div>
            </div>
          </div>
    
          <div aria-hidden="true" style={{ fontSize: "196px", lineHeight: "0.8", fontWeight: "800", letterSpacing: "-0.06em", color: "#141B3A", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", marginBottom: "-18px", userSelect: "none" }}>PicAssist</div>
        </div>
        <div style={{ position: "relative", maxWidth: "1200px", margin: "0 auto", display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "12px", padding: "20px 0 28px", borderTop: "1px solid #2B3463", fontSize: "13px" }}>
          <span>© 2026 PicAssist, a product by picsoftware. Made in India.</span>
          <span>WhatsApp is a trademark of Meta Platforms, Inc.</span>
        </div>
      </footer>
  );
}
