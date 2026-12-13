export default function StatsStrip() {
  return (
      <section style={{ padding: "32px 24px", background: "#F5A524" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "20px", color: "#0B1028" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}><strong style={{ fontSize: "30px", fontWeight: "800" }}>24x7</strong><span style={{ fontSize: "14px", fontWeight: "500" }}>Replies, nights and Sundays too</span></div>
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}><strong style={{ fontSize: "30px", fontWeight: "800" }}>11 languages</strong><span style={{ fontSize: "14px", fontWeight: "500" }}>Including Hindi and Hinglish</span></div>
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}><strong style={{ fontSize: "30px", fontWeight: "800" }}>30 minutes</strong><span style={{ fontSize: "14px", fontWeight: "500" }}>From signup to live</span></div>
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}><strong style={{ fontSize: "30px", fontWeight: "800" }}>0 guesses</strong><span style={{ fontSize: "14px", fontWeight: "500" }}>Answers only from your own info</span></div>
        </div>
      </section>
  );
}
