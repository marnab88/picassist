import Pia from '../Pia';

export default function Hero() {
  return (
      <section style={{ background: "#0B1028", color: "#FFFFFF", padding: "0 24px 96px", overflow: "hidden" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <nav style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px", padding: "24px 0" }}>
            <a href="#" style={{ display: "flex", alignItems: "center", gap: "12px", textDecoration: "none" }}>
              <svg viewBox="0 0 64 64" width="56" height="56" role="img" aria-label="PicAssist"><path d="M32 6 C50 6 58 14 58 30 C58 46 50 54 32 54 C28 54 24.5 53.6 21.5 52.8 L10 58.5 L12.5 47.5 C8 43 6 37.5 6 30 C6 14 14 6 32 6 Z" fill="#FFFFFF"></path><path d="M31 16 C32.4 25.6 34.4 27.6 44 29 C34.4 30.4 32.4 32.4 31 42 C29.6 32.4 27.6 30.4 18 29 C27.6 27.6 29.6 25.6 31 16 Z" fill="#0E9F6E"></path><path d="M44 13 C44.5 16.5 45.5 17.5 49 18 C45.5 18.5 44.5 19.5 44 23 C43.5 19.5 42.5 18.5 39 18 C42.5 17.5 43.5 16.5 44 13 Z" fill="#F5A524"></path></svg>
              <span style={{ fontSize: "34px", fontWeight: "800", letterSpacing: "-0.035em", color: "#FFFFFF" }}>P<span style={{ position: "relative", display: "inline-block" }}>ı<span style={{ position: "absolute", left: "50%", top: "0.2em", width: "0.17em", height: "0.17em", marginLeft: "-0.085em", borderRadius: "50%", background: "#F5A524" }}></span></span>c<span style={{ color: "#6EE7B7" }}>Assist</span></span>
            </a>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "28px", fontSize: "15px", fontWeight: "500" }}>
              <a href="#features" style={{ color: "#D6D9EE", textDecoration: "none" }}>Features</a>
              <a href="#industries" style={{ color: "#D6D9EE", textDecoration: "none" }}>Industries</a>
              <a href="#pricing" style={{ color: "#D6D9EE", textDecoration: "none" }}>Pricing</a>
              <a href="/demo/whatsapp" style={{ color: "#F5A524", textDecoration: "none", fontWeight: "700" }}>Try the bot</a>
              <a href="/app/login" style={{ color: "#D6D9EE", textDecoration: "none" }}>Business app</a>
              <a href="/login" style={{ color: "#D6D9EE", textDecoration: "none" }}>Log in</a>
              <a href="/signup" style={{ background: "#F5A524", color: "#0B1028", textDecoration: "none", fontWeight: "700", padding: "12px 20px", borderRadius: "999px" }}>Start free trial</a>
            </div>
          </nav>
    
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "56px", paddingTop: "56px" }}>
            <div style={{ flex: "1 1 480px", minWidth: "0", display: "flex", flexDirection: "column", gap: "24px" }}>
              <span style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: "8px", border: "1px solid #2B3463", borderRadius: "999px", padding: "8px 14px", fontSize: "13px", fontWeight: "600", color: "#B8BDD9" }}><span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#34D399" }}></span>Built on the official WhatsApp Business Platform</span>
              <h1 style={{ margin: "0", fontSize: "64px", lineHeight: "1.04", fontWeight: "800", letterSpacing: "-0.035em" }}>Your business replies at midnight. <span style={{ color: "#F5A524", fontStyle: "italic" }}>You don't have to.</span></h1>
              <p style={{ margin: "0", fontSize: "19px", lineHeight: "1.6", color: "#B8BDD9", maxWidth: "540px" }}>PicAssist puts Pia, an AI receptionist, on your own WhatsApp number. She answers questions, books appointments, collects payments and asks for Google reviews, 24x7.</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "14px" }}>
                <a href="/signup" style={{ background: "#F5A524", color: "#0B1028", textDecoration: "none", fontWeight: "700", fontSize: "16px", padding: "16px 26px", borderRadius: "999px" }}>Start 14-day free trial</a>
                <a href="/demo/whatsapp" style={{ border: "1.5px solid #3A4478", color: "#FFFFFF", textDecoration: "none", fontWeight: "600", fontSize: "16px", padding: "16px 26px", borderRadius: "999px" }}>Try the WhatsApp demo</a>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", fontSize: "14px", color: "#B8BDD9" }}>
                <span>No card needed</span><span style={{ color: "#3A4478" }}>|</span><span>Live in about 30 minutes</span><span style={{ color: "#3A4478" }}>|</span><span>Keep your WhatsApp Business app</span>
              </div>
            </div>
    
            <div style={{ flex: "1 1 420px", minWidth: "0", display: "flex", justifyContent: "center", position: "relative", padding: "24px 0" }}>
              <div style={{ width: "320px", background: "#141B3A", border: "1px solid #2B3463", borderRadius: "40px", padding: "12px", boxSizing: "border-box" }}>
                <div style={{ background: "#F4EFE6", borderRadius: "30px", overflow: "hidden" }}>
                  <div style={{ background: "#0E2A4A", padding: "16px 18px", display: "flex", alignItems: "center", gap: "10px" }}>
                    <div style={{ width: "36px", height: "36px", borderRadius: "50%", background: "#34D399", color: "#0B1028", fontWeight: "800", fontSize: "14px", display: "flex", alignItems: "center", justifyContent: "center" }}>RD</div>
                    <div style={{ display: "flex", flexDirection: "column" }}><span style={{ fontSize: "15px", fontWeight: "700", color: "#FFFFFF" }}>Rao Dental Care</span><span style={{ fontSize: "12px", color: "#A7F3D0" }}>online</span></div>
                  </div>
                  <div style={{ padding: "16px 12px 20px", display: "flex", flexDirection: "column", gap: "10px", fontSize: "14px", lineHeight: "1.45", color: "#0B1028" }}>
                    <div style={{ alignSelf: "flex-end", maxWidth: "82%", background: "#D9F2E3", borderRadius: "14px 14px 4px 14px", padding: "9px 12px" }}>Is the dentist free tomorrow evening? <span style={{ fontSize: "11px", color: "#4B5170" }}>11:52 pm</span></div>
                    <div style={{ alignSelf: "flex-start", maxWidth: "86%", background: "#FFFFFF", borderRadius: "14px 14px 14px 4px", padding: "9px 12px" }}>Hi Ananya! Dr Rao has 5:30 pm and 6:15 pm open tomorrow. Which one suits you?</div>
                    <div style={{ display: "flex", gap: "8px" }}><span style={{ background: "#FFFFFF", border: "1px solid #CFE9DA", borderRadius: "10px", padding: "7px 12px", fontWeight: "600", color: "#047857" }}>5:30 pm</span><span style={{ background: "#FFFFFF", border: "1px solid #CFE9DA", borderRadius: "10px", padding: "7px 12px", fontWeight: "600", color: "#047857" }}>6:15 pm</span></div>
                    <div style={{ alignSelf: "flex-end", maxWidth: "82%", background: "#D9F2E3", borderRadius: "14px 14px 4px 14px", padding: "9px 12px" }}>6:15 please</div>
                    <div style={{ alignSelf: "flex-start", maxWidth: "86%", background: "#FFFFFF", borderRadius: "14px 14px 14px 4px", padding: "9px 12px" }}>Booked for Wed, 6:15 pm with Dr Rao. I'll remind you 2 hours before.</div>
                  </div>
                </div>
              </div>
              <div style={{ position: "absolute", left: "-40px", top: "72px", background: "#FFFFFF", color: "#0B1028", borderRadius: "16px", padding: "12px 16px", display: "flex", alignItems: "center", gap: "10px", boxShadow: "0 12px 32px rgba(0,0,0,0.25)" }}>
                <span style={{ width: "32px", height: "32px", borderRadius: "50%", background: "#F5A524", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0B1028" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg></span>
                <span style={{ display: "flex", flexDirection: "column" }}><strong style={{ fontSize: "14px" }}>New booking</strong><span style={{ fontSize: "12px", color: "#4B5170" }}>Wed, 6:15 pm</span></span>
              </div>
              <div style={{ position: "absolute", right: "0", bottom: "40px" }}>
                <Pia mood="night" size={150} />
              </div>
            </div>
          </div>
        </div>
      </section>
  );
}
