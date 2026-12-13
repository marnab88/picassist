export default function DayWithPia() {
  return (
      <section style={{ padding: "96px 24px" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxWidth: "720px" }}>
            <p style={{ margin: "0", fontSize: "14px", fontWeight: "700", letterSpacing: "0.12em", textTransform: "uppercase", color: "#B45309" }}>A day with Pia</p>
            <h2 style={{ margin: "0", fontSize: "44px", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>While your team works, sleeps or takes lunch, Pia keeps every chat moving.</h2>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "20px" }}>
            <div style={{ background: "#FFFFFF", border: "1px solid #EADFCB", borderRadius: "22px", padding: "24px", display: "flex", flexDirection: "column", gap: "12px" }}>
              <span style={{ fontSize: "13px", fontWeight: "700", color: "#B45309" }}>8:00 am</span>
              <h3 style={{ margin: "0", fontSize: "19px", fontWeight: "700" }}>Reminders go out</h3>
              <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.55", color: "#4B5170" }}>Today's customers get a reminder with Confirm and Reschedule buttons. Fewer no-shows.</p>
            </div>
            <div style={{ background: "#FFFFFF", border: "1px solid #EADFCB", borderRadius: "22px", padding: "24px", display: "flex", flexDirection: "column", gap: "12px" }}>
              <span style={{ fontSize: "13px", fontWeight: "700", color: "#B45309" }}>1:30 pm</span>
              <h3 style={{ margin: "0", fontSize: "19px", fontWeight: "700" }}>Lunch-hour rush</h3>
              <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.55", color: "#4B5170" }}>Fifteen people ask about prices at once. Pia answers all of them from your price list.</p>
            </div>
            <div style={{ background: "#FFFFFF", border: "1px solid #EADFCB", borderRadius: "22px", padding: "24px", display: "flex", flexDirection: "column", gap: "12px" }}>
              <span style={{ fontSize: "13px", fontWeight: "700", color: "#B45309" }}>6:40 pm</span>
              <h3 style={{ margin: "0", fontSize: "19px", fontWeight: "700" }}>Visit done, review asked</h3>
              <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.55", color: "#4B5170" }}>Two hours after the appointment, Pia sends your Google review link with a thank-you.</p>
            </div>
            <div style={{ background: "#0B1028", borderRadius: "22px", padding: "24px", display: "flex", flexDirection: "column", gap: "12px", color: "#FFFFFF" }}>
              <span style={{ fontSize: "13px", fontWeight: "700", color: "#F5A524" }}>11:52 pm</span>
              <h3 style={{ margin: "0", fontSize: "19px", fontWeight: "700" }}>Midnight booking</h3>
              <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.55", color: "#B8BDD9" }}>A new customer books and pays the deposit by UPI. You see it in the morning.</p>
            </div>
          </div>
        </div>
      </section>
  );
}
