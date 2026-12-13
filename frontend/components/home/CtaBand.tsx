import Pia from '../Pia';

export default function CtaBand() {
  return (
      <section style={{ padding: "0 24px 96px" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", background: "#F5A524", borderRadius: "32px", padding: "48px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "32px", boxSizing: "border-box" }}>
          <Pia mood="wave" size={180} />
          <div style={{ flex: "1 1 360px", minWidth: "0", display: "flex", flexDirection: "column", gap: "12px" }}>
            <h2 style={{ margin: "0", fontSize: "40px", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em", color: "#0B1028" }}>Pia is awake. Is your inbox?</h2>
            <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.55", color: "#3A2A05" }}>Start free for 14 days. Set up in an afternoon, cancel any time.</p>
          </div>
          <a href="/signup" style={{ background: "#0B1028", color: "#FFFFFF", textDecoration: "none", fontWeight: "700", fontSize: "16px", padding: "18px 28px", borderRadius: "999px" }}>Start free trial</a>
        </div>
      </section>
  );
}
