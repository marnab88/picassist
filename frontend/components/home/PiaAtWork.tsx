import Pia from '../Pia';

export default function PiaAtWork() {
  return (
      <section style={{ padding: "0 24px 96px" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "32px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxWidth: "760px" }}>
            <p style={{ margin: "0", fontSize: "14px", fontWeight: "700", letterSpacing: "0.12em", textTransform: "uppercase", color: "#B45309" }}>Meet Pia at work</p>
            <h2 style={{ margin: "0", fontSize: "48px", lineHeight: "1.05", fontWeight: "800", letterSpacing: "-0.035em" }}>A small assistant. <span style={{ fontStyle: "italic", color: "#B45309" }}>A calmer front desk.</span></h2>
          </div>
    
          <div className="pa-bento">
            <div className="pa-b1" style={{ position: "relative", overflow: "hidden", background: "#0B1028", borderRadius: "28px", padding: "32px", minHeight: "620px", display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: "12px", color: "#FFFFFF", boxSizing: "border-box" }}>
              <svg className="pa-twinkle" style={{ position: "absolute", left: "14%", top: "22%" }} width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" fill="#F5A524"></path></svg>
              <svg className="pa-twinkle" style={{ position: "absolute", right: "14%", top: "14%", animationDelay: "0.7s" }} width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" fill="#34D399"></path></svg>
              <svg className="pa-twinkle" style={{ position: "absolute", right: "22%", top: "40%", animationDelay: "1.3s" }} width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" fill="#F5A524"></path></svg>
              <div style={{ position: "absolute", left: "0", right: "0", top: "40px", height: "300px", display: "flex", justifyContent: "center" }}>
                <div style={{ position: "absolute", top: "40px", width: "260px", height: "260px", borderRadius: "50%", background: "#1F2A6B", opacity: "0.55" }}></div>
                <div className="pa-float" style={{ position: "relative" }}><Pia mood="wave" size={250} /></div>
              </div>
              <div className="pa-row" style={{ alignSelf: "flex-end", maxWidth: "78%", background: "#FFFFFF", color: "#0B1028", borderRadius: "14px 14px 4px 14px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "2px", animationDelay: "0.3s" }}><span style={{ fontSize: "10px", fontWeight: "800", letterSpacing: "0.1em", color: "#4B5170" }}>PATIENT</span><span style={{ fontSize: "15px" }}>Can you book me a doctor's appointment?</span></div>
              <div className="pa-row" style={{ alignSelf: "flex-start", maxWidth: "82%", background: "#FDE7B8", color: "#0B1028", borderRadius: "14px 14px 14px 4px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "2px", animationDelay: "1s" }}><span style={{ fontSize: "10px", fontWeight: "800", letterSpacing: "0.1em", color: "#92400E" }}>PIA</span><span style={{ fontSize: "15px" }}>Of course! Which doctor, and which day suits you?</span></div>
              <h3 style={{ margin: "16px 0 0", fontSize: "30px", fontWeight: "800", letterSpacing: "-0.02em" }}>Make the first hello count.</h3>
              <p style={{ margin: "0", fontSize: "16px", lineHeight: "1.55", color: "#C9CDE6" }}>Pia answers patients instantly on WhatsApp, your website chat and Instagram, day or night.</p>
            </div>
    
            <div className="pa-b2" style={{ background: "#EFE6D6", borderRadius: "28px", padding: "28px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "24px", boxSizing: "border-box", overflow: "hidden" }}>
              <div style={{ flex: "1 1 320px", minWidth: "0", background: "#FFFFFF", borderRadius: "20px", padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", paddingBottom: "12px", borderBottom: "1px solid #EEE7DA" }}>
                  <svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true"><path d="M32 6 C50 6 58 14 58 30 C58 46 50 54 32 54 C28 54 24.5 53.6 21.5 52.8 L10 58.5 L12.5 47.5 C8 43 6 37.5 6 30 C6 14 14 6 32 6 Z" fill="#0F172A"></path><path d="M31 16 C32.4 25.6 34.4 27.6 44 29 C34.4 30.4 32.4 32.4 31 42 C29.6 32.4 27.6 30.4 18 29 C27.6 27.6 29.6 25.6 31 16 Z" fill="#34D399"></path></svg>
                  <span style={{ fontSize: "15px", fontWeight: "600" }}>Pia is listening</span>
                  <span style={{ display: "flex", gap: "4px" }}><span className="pa-dot"></span><span className="pa-dot" style={{ animationDelay: "0.15s" }}></span><span className="pa-dot" style={{ animationDelay: "0.3s" }}></span></span>
                </div>
                <div style={{ background: "#D9F2E3", borderRadius: "12px", padding: "10px 14px", display: "flex", flexDirection: "column", gap: "2px" }}><span style={{ fontSize: "15px", fontWeight: "600" }}>I need a skin doctor this Friday evening.</span><span style={{ fontSize: "12px", color: "#4B5170" }}>WhatsApp, new patient</span></div>
                <p style={{ margin: "4px 0 0", fontSize: "11px", fontWeight: "800", letterSpacing: "0.1em", color: "#B45309" }}>WHAT PIA UNDERSTOOD</p>
                <div className="pa-row" style={{ display: "flex", justifyContent: "space-between", gap: "12px", fontSize: "14px", paddingBottom: "8px", borderBottom: "1px solid #EEE7DA", animationDelay: "0.4s" }}><span style={{ color: "#4B5170" }}>Need</span><strong>Dermatology consult</strong></div>
                <div className="pa-row" style={{ display: "flex", justifyContent: "space-between", gap: "12px", fontSize: "14px", paddingBottom: "8px", borderBottom: "1px solid #EEE7DA", animationDelay: "0.8s" }}><span style={{ color: "#4B5170" }}>When</span><strong>Friday, after 5 pm</strong></div>
                <div className="pa-row" style={{ display: "flex", justifyContent: "space-between", gap: "12px", fontSize: "14px", animationDelay: "1.2s" }}><span style={{ color: "#4B5170" }}>Patient</span><strong>First visit</strong></div>
              </div>
              <div style={{ flex: "1 1 260px", minWidth: "0", display: "flex", alignItems: "center", gap: "12px" }}>
                <div className="pa-float" style={{ flex: "none", animationDelay: "0.6s" }}><Pia mood="thinking" size={130} /></div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <h3 style={{ margin: "0", fontSize: "28px", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.02em" }}>It understands the ask.</h3>
                  <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.55", color: "#4B5170" }}>A couple of quick questions capture what each patient needs, so no one has to repeat themselves.</p>
                </div>
              </div>
            </div>
    
            <div style={{ background: "#F5A524", borderRadius: "28px", padding: "24px", display: "flex", flexDirection: "column", gap: "20px", boxSizing: "border-box" }}>
              <div style={{ background: "#FFFFFF", borderRadius: "18px", padding: "18px", display: "flex", flexDirection: "column", gap: "10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", paddingBottom: "10px", borderBottom: "1px solid #EEE7DA" }}><span style={{ width: "30px", height: "30px", borderRadius: "50%", background: "#0B1028", color: "#F5A524", fontSize: "13px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center" }}>P</span><span style={{ fontSize: "15px", fontWeight: "600" }}>Here are your options</span></div>
                <a href="#" className="pa-row" style={{ background: "#0B1028", color: "#FFFFFF", textDecoration: "none", textAlign: "center", fontSize: "14px", fontWeight: "700", padding: "12px", borderRadius: "10px", animationDelay: "0.3s" }}>Fri, 5:30 pm with Dr Sharma</a>
                <a href="#" className="pa-row" style={{ background: "#FDE7B8", color: "#0B1028", textDecoration: "none", textAlign: "center", fontSize: "14px", fontWeight: "700", padding: "12px", borderRadius: "10px", animationDelay: "0.6s" }}>Fri, 6:15 pm with Dr Sharma</a>
                <a href="#" className="pa-row" style={{ border: "1.5px solid #0B1028", color: "#0B1028", textDecoration: "none", textAlign: "center", fontSize: "14px", fontWeight: "600", padding: "11px", borderRadius: "10px", animationDelay: "0.9s" }}>Request a call from the clinic</a>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", color: "#0B1028" }}>
                <h3 style={{ margin: "0", fontSize: "26px", fontWeight: "800", letterSpacing: "-0.02em" }}>Keeps it moving.</h3>
                <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.55", color: "#3A2A05" }}>Pia offers real open slots, a payment link or a callback, all inside the same chat.</p>
              </div>
            </div>
    
            <div style={{ background: "#141B3A", borderRadius: "28px", padding: "24px", display: "flex", flexDirection: "column", gap: "20px", boxSizing: "border-box", color: "#FFFFFF" }}>
              <div style={{ background: "#FFFFFF", color: "#0B1028", borderRadius: "18px", padding: "18px", display: "flex", flexDirection: "column", gap: "10px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", paddingBottom: "10px", borderBottom: "1px solid #EEE7DA" }}><span style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", fontWeight: "800", letterSpacing: "0.06em" }}><span className="pa-twinkle" style={{ width: "9px", height: "9px", borderRadius: "50%", background: "#0E9F6E" }}></span>READY FOR YOUR TEAM</span><span style={{ background: "#FDE7B8", borderRadius: "999px", padding: "4px 10px", fontSize: "12px", fontWeight: "700" }}>Team inbox</span></div>
                <span style={{ fontSize: "12px", fontWeight: "700", color: "#047857" }}>Patient summary</span>
                <span className="pa-row" style={{ fontSize: "14.5px", lineHeight: "1.5", animationDelay: "0.4s" }}>Wants a dermatology consult on Friday after 5 pm. First visit, asked about consultation fees.</span>
                <span className="pa-row" style={{ fontSize: "13px", fontWeight: "700", color: "#B45309", animationDelay: "0.8s" }}>Booked: Fri, 5:30 pm with Dr Sharma</span>
                <span style={{ display: "flex", alignItems: "center", gap: "8px", paddingTop: "10px", borderTop: "1px solid #EEE7DA", fontSize: "13px", color: "#4B5170" }}><span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#D9F2E3", color: "#047857", fontSize: "11px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center" }}>R</span>Full chat attached for reception</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <h3 style={{ margin: "0", fontSize: "26px", fontWeight: "800", letterSpacing: "-0.02em" }}>Hands off with notes.</h3>
                <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.55", color: "#C9CDE6" }}>When a person is needed, your front desk gets the chat and a short summary, ready to continue.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
  );
}
