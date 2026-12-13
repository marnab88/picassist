export default function SetupSteps() {
  return (
      <section style={{ padding: "96px 24px" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
          <h2 style={{ margin: "0", fontSize: "44px", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em", textAlign: "center" }}>Live in three steps</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "8px" }}><span style={{ width: "48px", height: "48px", borderRadius: "50%", background: "#F5A524", fontSize: "20px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center" }}>1</span><h3 style={{ margin: "0", fontSize: "21px", fontWeight: "700" }}>Connect your number</h3><p style={{ margin: "0", fontSize: "16px", lineHeight: "1.55", color: "#4B5170" }}>Log in with Facebook and link your WhatsApp Business number. You keep using the app on your phone.</p></div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "8px" }}><span style={{ width: "48px", height: "48px", borderRadius: "50%", background: "#F5A524", fontSize: "20px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center" }}>2</span><h3 style={{ margin: "0", fontSize: "21px", fontWeight: "700" }}>Teach Pia your business</h3><p style={{ margin: "0", fontSize: "16px", lineHeight: "1.55", color: "#4B5170" }}>Choose your industry, add services and prices, or paste your website link. Test her in the chat preview.</p></div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "8px" }}><span style={{ width: "48px", height: "48px", borderRadius: "50%", background: "#F5A524", fontSize: "20px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center" }}>3</span><h3 style={{ margin: "0", fontSize: "21px", fontWeight: "700" }}>Go live and share</h3><p style={{ margin: "0", fontSize: "16px", lineHeight: "1.55", color: "#4B5170" }}>Print your QR code, add the chat button to your website and watch bookings arrive.</p></div>
          </div>
        </div>
      </section>
  );
}
