import Pia from '../Pia';

const COLUMNS: { title: string; links: [string, string, boolean?][] }[] = [
  {
    title: 'Product',
    links: [['WhatsApp bot demo', '/demo/whatsapp'], ['Pricing', '/#pricing'], ['Business app', '/app/login'], ['Start free trial', '/signup'], ['Log in', '/login']],
  },
  {
    title: 'Industries',
    links: [['Laundry', '/demo/whatsapp?shop=laundry'], ['Grocery and kirana', '/demo/whatsapp?shop=grocery'], ['Vegetables and fruits', '/demo/whatsapp?shop=vegetables'], ['Salons and spas', '/demo/whatsapp?shop=salon'], ['Gyms', '/demo/whatsapp?shop=gym']],
  },
  {
    title: 'Contact',
    links: [['info@picassist.in', 'mailto:info@picassist.in'], ['+91 79787 42766', 'tel:+917978742766'], ['+91 98612 14269', 'tel:+919861214269'], ['WhatsApp us', 'https://wa.me/917978742766', true]],
  },
];

const SOCIAL: [string, string][] = [
  ['Instagram', 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17.5 6.5h.01'],
  ['LinkedIn', 'M4 4h16v16H4zM8 10v7M8 7h.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7'],
  ['YouTube', 'M6 5.5h12a3.5 3.5 0 0 1 3.5 3.5v6a3.5 3.5 0 0 1-3.5 3.5H6A3.5 3.5 0 0 1 2.5 15V9A3.5 3.5 0 0 1 6 5.5zM10 9.5l5 2.5-5 2.5z'],
  ['Facebook', 'M15 3h-2a4 4 0 0 0-4 4v3H7v3h2v8h3v-8h2.5l.5-3h-3V7a1 1 0 0 1 1-1h2z'],
];

export default function Footer() {
  return (
    <footer className="ft">
      <div className="ft-glow" aria-hidden="true" />
      <div className="ft-inner">
        <div className="ft-cta">
          <div className="ft-cta-pia"><Pia mood="night" size={64} /></div>
          <div style={{ flex: '1 1 300px', minWidth: 0 }}>
            <h2>Got a question at 2 am? <span>So did your customers.</span></h2>
            <p>Pia answers ours too. Message PicAssist on WhatsApp any time.</p>
          </div>
          <div className="ft-cta-btns">
            <a href="https://wa.me/917978742766" target="_blank" rel="noopener noreferrer" className="ft-btn wa">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z" /></svg>
              Chat on WhatsApp
            </a>
            <a href="/signup" className="ft-btn">Start free trial →</a>
          </div>
        </div>

        <div className="ft-main">
          <div className="ft-brand">
            <a href="/" className="ft-logo" aria-label="PicAssist home">
              <svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true"><path d="M32 6 C50 6 58 14 58 30 C58 46 50 54 32 54 C28 54 24.5 53.6 21.5 52.8 L10 58.5 L12.5 47.5 C8 43 6 37.5 6 30 C6 14 14 6 32 6 Z" fill="#FFFFFF" /><path d="M31 16 C32.4 25.6 34.4 27.6 44 29 C34.4 30.4 32.4 32.4 31 42 C29.6 32.4 27.6 30.4 18 29 C27.6 27.6 29.6 25.6 31 16 Z" fill="#0E9F6E" /><path d="M44 13 C44.5 16.5 45.5 17.5 49 18 C45.5 18.5 44.5 19.5 44 23 C43.5 19.5 42.5 18.5 39 18 C42.5 17.5 43.5 16.5 44 13 Z" fill="#F5A524" /></svg>
              <span>P<span className="ft-i">ı<i /></span>c<span style={{ color: '#6EE7B7' }}>Assist</span></span>
            </a>
            <p>The 24x7 WhatsApp receptionist for local businesses. Orders, bookings, payments and reviews, on your own number.</p>
            <div className="ft-social">
              {SOCIAL.map(([name, d]) => (
                <a key={name} href="#" aria-label={name}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
                </a>
              ))}
            </div>
          </div>

          {COLUMNS.map((col) => (
            <nav key={col.title} className="ft-col" aria-label={col.title}>
              <strong>{col.title}</strong>
              {col.links.map(([label, href, accent]) => (
                <a key={label} href={href} className={`ft-link${accent ? ' accent' : ''}`} {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{label}</a>
              ))}
            </nav>
          ))}
        </div>

        <div className="ft-mark" aria-hidden="true">PicAssist</div>

        <div className="ft-bottom">
          <span>© 2026 PicAssist · a product by <a href="https://picsoftware.in" target="_blank" rel="noopener noreferrer">picsoftware</a> · Made in India 🇮🇳</span>
          <span className="ft-legal">
            <a href="#">Privacy</a><a href="#">Terms</a>
            <span className="ft-meta">WhatsApp is a trademark of Meta Platforms, Inc.</span>
          </span>
          <a href="#" className="ft-top" aria-label="Back to top">↑</a>
        </div>
      </div>
    </footer>
  );
}
