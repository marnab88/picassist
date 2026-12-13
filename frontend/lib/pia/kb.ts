/**
 * Pia's knowledge base about PicAssist (Phase 1: Pia on picassist.in).
 * Every answer here is taken from what the website already says. Pia answers only from these entries.
 * To teach Pia something new, add or edit an entry; keep answers short, friendly and factual.
 */

export type KbEntry = {
  id: string;
  title: string;
  /** Ways visitors ask about this, plus keywords (English, Hinglish). */
  q: string[];
  /** The answer. Supports **bold**, line breaks, "- " bullets and [link text](/path). */
  a: string;
  /** Follow-up questions Pia suggests next, to keep the chat going. */
  follow: string[];
  /** Buying-intent topics make Pia offer to take contact details. */
  buying?: boolean;
};

export const CONTACT = {
  email: 'info@picassist.in',
  phones: ['+91 79787 42766', '+91 98612 14269'],
  whatsapp: '917978742766',
};

export const KB: KbEntry[] = [
  {
    id: 'what',
    title: 'What is PicAssist',
    q: ['what is picassist', 'what do you do', 'tell me about picassist', 'what is this', 'explain picassist', 'picassist kya hai', 'about you', 'what service', 'your product'],
    a: "PicAssist is a **24x7 AI receptionist for your WhatsApp**. I'm Pia, and I work on a business's own WhatsApp number to:\n- answer customer questions from your prices, services and timings\n- book appointments without double-booking\n- send reminders and collect UPI payments\n- ask happy customers for Google reviews\n\nYour team can take over any chat with one tap.",
    follow: ['How does it work?', 'Which businesses is it for?', 'How much does it cost?'],
  },
  {
    id: 'how',
    title: 'How PicAssist works',
    q: ['how does it work', 'how it works', 'how to use', 'how do i start', 'setup process', 'kaise kaam karta hai', 'steps', 'getting started', 'how to set up', 'onboarding'],
    a: "It's live in **three simple steps**, usually in about 30 minutes:\n1. **Connect your number:** log in with Facebook and link your WhatsApp Business number. You keep using the app on your phone.\n2. **Teach Pia your business:** choose your industry, add services and prices, or paste your website link. You can test me in a chat preview.\n3. **Go live and share:** print your QR code, add the chat button to your website, and bookings start arriving.",
    follow: ['Can I keep my WhatsApp Business app?', 'Start a free trial', 'What features do I get?'],
    buying: true,
  },
  {
    id: 'features',
    title: 'Features',
    q: ['features', 'what can it do', 'what can pia do', 'capabilities', 'functions', 'kya kya kar sakta', 'modules', 'what do i get'],
    a: "Here's what PicAssist does for you:\n- **AI answers** from your own prices, services and FAQs, never made up\n- **Bookings** with real free slots, no double-booking\n- **Automatic reminders** a day and 2 hours before, with reschedule buttons\n- **Team inbox** for your whole team, with one-tap takeover\n- **Google reviews** requested after each visit\n- **UPI payments** and booking deposits through your own Razorpay\n- **Weekly report in rupees** showing leads, bookings and revenue\n- **Replies in 11 languages**, including Hindi and Hinglish",
    follow: ['Tell me about bookings', 'How does the team inbox work?', 'How much does it cost?'],
  },
  {
    id: 'industries',
    title: 'Industries',
    q: ['which business', 'industries', 'who is it for', 'is it for clinic', 'salon', 'gym', 'restaurant', 'real estate', 'coaching', 'garage', 'home services', 'dentist', 'spa', 'my business type', 'other business', 'shop'],
    a: "PicAssist comes with ready-made setups for:\n- Clinics and dentists\n- Salons and spas\n- Gyms and yoga studios\n- Coaching classes\n- Real estate\n- Restaurants and cafes\n- Home services and garages\n\n**Other business?** No problem. CA firms, pet groomers, tutors, travel agents, shops: Pia learns any business from its own services, prices and hours.",
    follow: ['How does it work?', 'Can I see a demo?', 'How much does it cost?'],
  },
  {
    id: 'pricing',
    title: 'Pricing',
    q: ['price', 'pricing', 'cost', 'how much', 'charges', 'fees', 'plans', 'subscription', 'kitna', 'kitne ka', 'rate', 'monthly', 'package', 'expensive', 'cheap'],
    a: "Our plans (prices exclude GST):\n- **Starter, ₹1,299/month:** 600 AI replies, 2 team members, bookings, reminders, reviews, QR codes and website button\n- **Growth, ₹3,499/month** (most popular): 2,500 AI replies, unlimited team members, learns from your website and PDFs, UPI payment links, follow-ups, campaigns and weekly ROI report\n- **Pro, ₹8,999/month:** 7,000 AI replies, up to 3 WhatsApp numbers, multi-branch, automations, Instagram and Facebook inbox, API and priority support\n\nEvery plan starts with a **14-day free trial**, no card needed.",
    follow: ['Start a free trial', 'What are WhatsApp message charges?', 'Which plan is right for me?'],
    buying: true,
  },
  {
    id: 'which-plan',
    title: 'Choosing a plan',
    q: ['which plan', 'best plan', 'recommend plan', 'plan for me', 'which one should i take', 'konsa plan'],
    a: "A simple way to choose:\n- **Starter** suits a single-person business with a few chats a day.\n- **Growth** suits most clinics, salons and gyms: unlimited team, website learning and UPI payments.\n- **Pro** is for businesses with several branches or up to 3 WhatsApp numbers.\n\nThe free trial includes everything in Growth for 14 days, so you can decide after trying it.",
    follow: ['Start a free trial', 'Talk to the team', 'What happens after the trial?'],
    buying: true,
  },
  {
    id: 'trial',
    title: 'Free trial',
    q: ['free trial', 'trial', 'try for free', 'free', 'test it', 'start', 'sign up', 'signup', 'register', 'create account', 'join'],
    a: "You can try PicAssist **free for 14 days**. No card is needed, and the trial includes everything in the Growth plan. Signup takes 5 short steps: your account, your business, your WhatsApp number, teaching Pia, and choosing a plan for after the trial.\n\n[Start your free trial](/signup)",
    follow: ['What happens after the trial?', 'How does it work?', 'Can I keep my WhatsApp Business app?'],
    buying: true,
  },
  {
    id: 'after-trial',
    title: 'After the trial',
    q: ['after trial', 'trial ends', 'cancel', 'cancellation', 'lock in', 'contract', 'refund', 'stop subscription'],
    a: "Before your 14 days end, I'll remind you. You then continue on the plan you picked during signup, or you can cancel any time. There's no card needed to start, so nothing is charged during the trial.",
    follow: ['How much does it cost?', 'Talk to the team'],
    buying: true,
  },
  {
    id: 'coexistence',
    title: 'Keep your WhatsApp Business app',
    q: ['keep my number', 'same number', 'my existing number', 'whatsapp business app', 'phone app', 'new number', 'change number', 'existing whatsapp', 'number change', 'apna number'],
    a: "Yes! You can **use your existing WhatsApp Business number** and keep using the WhatsApp Business app on your phone. Pia works alongside you on the same number, so your customers keep messaging the number they already know. If you prefer, you can also use a fresh number just for Pia and your team inbox.",
    follow: ['How does it work?', 'Is it the official WhatsApp API?', 'Start a free trial'],
  },
  {
    id: 'official',
    title: 'Official WhatsApp platform',
    q: ['official', 'whatsapp api', 'meta', 'business api', 'banned', 'block', 'safe', 'legal', 'cloud api', 'ban'],
    a: "PicAssist is **built on the official WhatsApp Business Platform**. You connect your number through Meta's own secure signup window (Log in with Facebook), so there are no unofficial apps or tricks that could get your number blocked.",
    follow: ['What are WhatsApp message charges?', 'Can I keep my WhatsApp Business app?'],
  },
  {
    id: 'meta-charges',
    title: 'WhatsApp message charges',
    q: ['message charges', 'meta charges', 'whatsapp charges', 'per message', 'conversation charges', 'extra cost', 'hidden charges', 'wallet'],
    a: "WhatsApp (Meta) charges for some business messages, such as marketing messages. PicAssist **passes these on at cost from your wallet**, so there are no hidden markups. Plan prices exclude GST.",
    follow: ['How much does it cost?', 'Talk to the team'],
    buying: true,
  },
  {
    id: 'ai',
    title: 'How Pia answers',
    q: ['ai', 'chatgpt', 'wrong answer', 'accurate', 'make up', 'hallucinate', 'how does pia know', 'train', 'teach', 'learn my business', 'knowledge', 'website scan'],
    a: "Pia answers **only from your own information**: the services, prices, timings and FAQs you add, and pages from your website. She never makes up a price. If she isn't sure, she says so and hands the chat to your team instead of guessing. You can paste your website link and Pia learns your services and prices in seconds.",
    follow: ['How does the team inbox work?', 'Which languages does Pia speak?', 'How does it work?'],
  },
  {
    id: 'languages',
    title: 'Languages',
    q: ['language', 'hindi', 'hinglish', 'tamil', 'telugu', 'marathi', 'bengali', 'gujarati', 'kannada', 'malayalam', 'arabic', 'regional', 'bhasha'],
    a: "Pia replies in **11 languages**: English, Hindi, Hinglish, Marathi, Tamil, Telugu, Kannada, Malayalam, Bengali, Gujarati and Arabic. She detects the customer's language automatically, and you choose which languages to switch on.",
    follow: ['How does Pia answer?', 'What features do I get?'],
  },
  {
    id: 'bookings',
    title: 'Bookings and reminders',
    q: ['booking', 'appointment', 'slot', 'calendar', 'schedule', 'double booking', 'reminder', 'no show', 'reschedule', 'table booking', 'site visit'],
    a: "Customers pick a **real free slot** right in the WhatsApp chat, so there's no double-booking. Pia sends a reminder **a day before and 2 hours before**, with Confirm and Reschedule buttons, which means fewer no-shows. Late-night bookings happen too: a customer can book and pay a deposit by UPI at midnight, and you see it in the morning.",
    follow: ['Can customers pay online?', 'How does the team inbox work?', 'Start a free trial'],
  },
  {
    id: 'payments',
    title: 'UPI payments',
    q: ['payment', 'upi', 'razorpay', 'pay online', 'deposit', 'advance', 'collect money', 'payment link'],
    a: "Pia can send **UPI payment links** and take booking deposits through **your own Razorpay account**, so the money goes straight to you. When a customer pays, the chat updates automatically. Payment links are part of the Growth and Pro plans.",
    follow: ['Tell me about bookings', 'How much does it cost?'],
  },
  {
    id: 'inbox',
    title: 'Team inbox and handoff',
    q: ['team inbox', 'inbox', 'staff', 'take over', 'human reply', 'my team', 'agents', 'multiple users', 'team members', 'handoff'],
    a: "Every chat lands in **one team inbox** for your whole team (unlimited team members on Growth and Pro). Tap **Take over** and Pia steps back so a person can reply; tap again and she returns. When Pia isn't sure about something, she hands the chat to your team with a short summary.",
    follow: ['How does Pia answer?', 'How much does it cost?'],
  },
  {
    id: 'reviews',
    title: 'Google reviews',
    q: ['google review', 'reviews', 'rating', 'feedback', 'stars'],
    a: "After each visit, Pia sends your **Google review link** with a thank-you, about two hours after the appointment. Unhappy customers can message you privately first, so you hear about problems before they become public.",
    follow: ['What features do I get?', 'Start a free trial'],
  },
  {
    id: 'report',
    title: 'Weekly report',
    q: ['report', 'analytics', 'roi', 'revenue', 'dashboard', 'stats', 'leads report', 'qr code', 'source tracking'],
    a: "Every Monday you get a **weekly report in rupees** on WhatsApp: leads, bookings and revenue Pia brought in, and which QR code, ad or link each customer came from.",
    follow: ['What features do I get?', 'How much does it cost?'],
  },
  {
    id: 'demo',
    title: 'Demo',
    q: ['demo', 'see it working', 'example', 'show me', 'presentation', 'meeting', 'call me', 'live demo'],
    a: "You can try a live demo right on this page: scroll to **\"Chat with Pia right here\"**, pick a business like a clinic or salon, and chat as a customer. For a personal demo for your business, share your name and WhatsApp number and our team will set one up.",
    follow: ['Start a free trial', 'Talk to the team', 'How much does it cost?'],
    buying: true,
  },
  {
    id: 'setup-time',
    title: 'Setup time',
    q: ['how long', 'how much time', 'setup time', 'how fast', 'how quickly', 'time to start', 'kitna time'],
    a: "Most businesses **go live in about 30 minutes**. You connect your number, teach Pia your services and prices (or paste your website), test her, and share your QR code.",
    follow: ['How does it work?', 'Start a free trial'],
    buying: true,
  },
  {
    id: 'data',
    title: 'Data and privacy',
    q: ['data', 'privacy', 'secure', 'security', 'my customers data', 'safe data', 'confidential'],
    a: "Each business's information is kept separate, and Pia only uses what you give her to answer your own customers. Your team stays in control and can take over any chat. For specific privacy questions, our team is happy to help.",
    follow: ['Talk to the team', 'Is it the official WhatsApp API?'],
  },
  {
    id: 'contact',
    title: 'Contact PicAssist',
    q: ['contact', 'phone number', 'email', 'call', 'reach you', 'address', 'support', 'customer care', 'help desk', 'number'],
    a: "You can reach the PicAssist team at:\n- **Email:** info@picassist.in\n- **Call or WhatsApp:** +91 79787 42766, +91 98612 14269\n\nOr share your name and number here and they'll get in touch.",
    follow: ['Talk to the team', 'Start a free trial'],
  },
  {
    id: 'who-is-pia',
    title: 'About Pia',
    q: ['who are you', 'your name', 'are you a bot', 'are you human', 'are you real', 'pia', 'robot'],
    a: "I'm **Pia**, the PicAssist assistant, an AI receptionist. On this website I help you understand PicAssist. For businesses, I answer their customers on WhatsApp 24x7. Whenever you'd like a person instead, just say \"talk to the team\".",
    follow: ['What is PicAssist?', 'How does it work?', 'Talk to the team'],
  },
];

export const STARTER_QUESTIONS = ['What is PicAssist?', 'How does it work?', 'How much does it cost?', 'Talk to the team'];
