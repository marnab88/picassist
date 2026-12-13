export default function Pricing() {
  return (
      <section id="pricing" style={{ padding: "0 24px 96px" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "center", textAlign: "center" }}>
            <h2 style={{ margin: "0", fontSize: "44px", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>Simple plans. 14 days free.</h2>
            <p style={{ margin: "0", fontSize: "17px", color: "#4B5170" }}>Prices exclude GST. WhatsApp message charges from Meta are passed on at cost from your wallet.</p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px", alignItems: "stretch" }}>
            <div style={{ background: "#FFFFFF", border: "1px solid #EADFCB", borderRadius: "26px", padding: "32px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <h3 style={{ margin: "0", fontSize: "20px", fontWeight: "700" }}>Starter</h3>
              <p style={{ margin: "0" }}><span style={{ fontSize: "44px", fontWeight: "800", letterSpacing: "-0.03em" }}>₹1,299</span><span style={{ fontSize: "15px", color: "#4B5170" }}> / month</span></p>
              <ul style={{ margin: "0", paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "8px", fontSize: "15px", color: "#4B5170" }}><li>600 AI replies a month</li><li>2 team members</li><li>Bookings, reminders, reviews</li><li>QR codes and website button</li></ul>
              <a href="/signup" style={{ marginTop: "auto", textAlign: "center", border: "1.5px solid #0B1028", color: "#0B1028", textDecoration: "none", fontWeight: "700", padding: "14px", borderRadius: "999px" }}>Start free trial</a>
            </div>
            <div style={{ background: "#0B1028", color: "#FFFFFF", borderRadius: "26px", padding: "32px", display: "flex", flexDirection: "column", gap: "16px", position: "relative" }}>
              <span style={{ position: "absolute", top: "-14px", left: "32px", background: "#F5A524", color: "#0B1028", fontSize: "13px", fontWeight: "800", padding: "6px 12px", borderRadius: "999px" }}>Most popular</span>
              <h3 style={{ margin: "0", fontSize: "20px", fontWeight: "700" }}>Growth</h3>
              <p style={{ margin: "0" }}><span style={{ fontSize: "44px", fontWeight: "800", letterSpacing: "-0.03em" }}>₹3,499</span><span style={{ fontSize: "15px", color: "#B8BDD9" }}> / month</span></p>
              <ul style={{ margin: "0", paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "8px", fontSize: "15px", color: "#D6D9EE" }}><li>2,500 AI replies a month</li><li>Unlimited team members</li><li>Learns from your website and PDFs</li><li>UPI payment links and follow-ups</li><li>Campaigns and weekly ROI report</li></ul>
              <a href="/signup" style={{ marginTop: "auto", textAlign: "center", background: "#F5A524", color: "#0B1028", textDecoration: "none", fontWeight: "700", padding: "14px", borderRadius: "999px" }}>Start free trial</a>
            </div>
            <div style={{ background: "#FFFFFF", border: "1px solid #EADFCB", borderRadius: "26px", padding: "32px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <h3 style={{ margin: "0", fontSize: "20px", fontWeight: "700" }}>Pro</h3>
              <p style={{ margin: "0" }}><span style={{ fontSize: "44px", fontWeight: "800", letterSpacing: "-0.03em" }}>₹8,999</span><span style={{ fontSize: "15px", color: "#4B5170" }}> / month</span></p>
              <ul style={{ margin: "0", paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "8px", fontSize: "15px", color: "#4B5170" }}><li>7,000 AI replies a month</li><li>Up to 3 WhatsApp numbers</li><li>Multi-branch and automations</li><li>Instagram and Facebook inbox</li><li>API, webhooks, priority support</li></ul>
              <a href="#contact" style={{ marginTop: "auto", textAlign: "center", border: "1.5px solid #0B1028", color: "#0B1028", textDecoration: "none", fontWeight: "700", padding: "14px", borderRadius: "999px" }}>Talk to us</a>
            </div>
          </div>
        </div>
      </section>
  );
}
