/**
 * Pia's brain without an AI model: intent detection plus keyword retrieval (BM25-style) over the knowledge base.
 * Runs on the server (/api/pia) and in the browser as a fallback, so Pia always answers.
 */
import { CONTACT, KB, STARTER_QUESTIONS, type KbEntry } from './kb';

export type Intent = 'greeting' | 'thanks' | 'bye' | 'human' | 'contact_info' | 'affirm' | 'deny' | 'question';

export type PiaReply = {
  reply: string;
  suggestions: string[];
  topic: string | null;
  confident: boolean;
  buying: boolean;
  intent: Intent;
  handoff: boolean;
  source: 'kb' | 'ai';
};

const STOP = new Set(
  'a an the is are am be to of for in on at and or my me i you your it this that with can do does did we our us please pls hi hello hey tell about what how which who will would could should there their them they have has had any some get give want need know just like more also its it\'s ka ki ke hai ho to se me mai main kya'.split(' '),
);

const SYNONYMS: Record<string, string> = {
  much: 'price', cost: 'price', costs: 'price', pricing: 'price', prices: 'price', fee: 'price', fees: 'price', charge: 'price', kitna: 'price', kitne: 'price', rate: 'price', plan: 'plan', plans: 'plan', package: 'plan',
  appointment: 'book', appointments: 'book', booking: 'book', bookings: 'book', slot: 'book', slots: 'book', schedule: 'book',
  wa: 'whatsapp', whatsap: 'whatsapp', watsapp: 'whatsapp',
  trial: 'trial', free: 'trial', signup: 'trial', register: 'trial',
  kaise: 'how', kese: 'how', work: 'work', works: 'work', working: 'work',
  agent: 'human', person: 'human', someone: 'human', executive: 'human',
  review: 'review', reviews: 'review', rating: 'review',
  upi: 'payment', pay: 'payment', payments: 'payment', razorpay: 'payment',
  clinic: 'clinic', clinics: 'clinic', doctor: 'clinic', dentist: 'clinic', dental: 'clinic', hospital: 'clinic',
};

function stem(w: string): string {
  if (SYNONYMS[w]) return SYNONYMS[w];
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('es')) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  return SYNONYMS[w] || w;
}

export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9₹\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function tokens(text: string): string[] {
  return normalize(text).split(' ').filter((w) => w && !STOP.has(w)).map(stem);
}

type Indexed = { entry: KbEntry; q: Set<string>; title: Set<string>; body: Set<string>; phrases: string[] };
const INDEX: Indexed[] = KB.map((e) => ({
  entry: e,
  q: new Set(tokens(e.q.join(' '))),
  title: new Set(tokens(e.title)),
  body: new Set(tokens(e.a)),
  phrases: e.q.map(normalize).filter((p) => p.includes(' ')),
}));

const IDF: Record<string, number> = (() => {
  const df: Record<string, number> = {};
  for (const ix of INDEX) for (const t of new Set([...ix.q, ...ix.title, ...ix.body])) df[t] = (df[t] || 0) + 1;
  const n = INDEX.length;
  const out: Record<string, number> = {};
  for (const [t, d] of Object.entries(df)) out[t] = Math.log(1 + (n - d + 0.5) / (d + 0.5));
  return out;
})();

/** Suggested follow-up questions that map straight to an entry. */
const CHIP_TARGET: Record<string, string> = {
  'what is picassist?': 'what', 'how does it work?': 'how', 'how much does it cost?': 'pricing', 'start a free trial': 'trial',
  'what features do i get?': 'features', 'which businesses is it for?': 'industries', 'can i see a demo?': 'demo',
  'can i keep my whatsapp business app?': 'coexistence', 'is it the official whatsapp api?': 'official',
  'what are whatsapp message charges?': 'meta-charges', 'which plan is right for me?': 'which-plan',
  'what happens after the trial?': 'after-trial', 'tell me about bookings': 'bookings', 'how does the team inbox work?': 'inbox',
  'can customers pay online?': 'payments', 'which languages does pia speak?': 'languages', 'how does pia answer?': 'ai',
};

export type Hit = { entry: KbEntry; score: number };

/** Words that decide the topic even when other words (like an industry name) also match. */
const BOOST: Record<string, string> = { reminder: 'bookings', inbox: 'inbox', time: 'setup-time', price: 'pricing', trial: 'trial', demo: 'demo', language: 'languages', hindi: 'languages', hinglish: 'languages', payment: 'payments', review: 'reviews' };

export function retrieve(query: string, limit = 4): Hit[] {
  const chip = CHIP_TARGET[query.trim().toLowerCase()];
  if (chip) {
    const e = KB.find((k) => k.id === chip);
    if (e) return [{ entry: e, score: 99 }];
  }
  const qt = tokens(query);
  const nq = ' ' + normalize(query) + ' ';
  const hits = INDEX.map((ix) => {
    let s = 0;
    for (const t of qt) {
      const idf = IDF[t] || 0.5;
      if (ix.q.has(t)) s += 3 * idf;
      else if (ix.title.has(t)) s += 2 * idf;
      else if (ix.body.has(t)) s += 0.5 * idf;
    }
    for (const p of ix.phrases) if (nq.includes(' ' + p + ' ')) s += 4 + p.split(' ').length;
    for (const t of qt) if (BOOST[t] === ix.entry.id) s += 12;
    return { entry: ix.entry, score: s };
  });
  return hits.filter((h) => h.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}

export function detectIntent(text: string): Intent {
  const t = normalize(text);
  if (/(\+?91[\s-]?)?[6-9]\d{9}\b/.test(text.replace(/[\s-]/g, '')) || /\S+@\S+\.\S+/.test(text)) return 'contact_info';
  if (/\b(talk|speak|connect|chat)\b.*\b(team|human|person|someone|agent|executive|support|customer care)\b/.test(t) || /\b(human|real person|customer care|call me|callback|call back)\b/.test(t) || t === 'talk to the team') return 'human';
  if (/^(hi+|hello+|hey+|hii+|namaste|namaskar|good (morning|afternoon|evening)|hola|yo)( pia)?$/.test(t)) return 'greeting';
  if (/^(thanks?|thank you|thx|ty|great|awesome|nice|cool|ok thanks|okay thanks|dhanyavad|shukriya)( pia| so much| a lot)?$/.test(t)) return 'thanks';
  if (/^(bye|goodbye|see you|that s all|thats all|no thanks|nothing else)$/.test(t)) return 'bye';
  if (/^(yes|yeah|yep|sure|ok|okay|haan|ha|ji|definitely|please)$/.test(t)) return 'affirm';
  if (/^(no|nope|nah|not now|later|nahi)$/.test(t)) return 'deny';
  return 'question';
}

const OPENERS = ['Happy to help!', 'Great question!', 'Sure!', 'Of course!', 'Good one!'];

export function pick<T>(list: T[], seed: string): T {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return list[h % list.length];
}

/** Answer without an AI model. `previous` is the visitor's previous message, used for short follow-ups. */
export function localAnswer(text: string, previous = ''): PiaReply {
  const intent = detectIntent(text);
  const base = { topic: null, confident: true, buying: false, handoff: false, source: 'kb' as const };
  if (intent === 'greeting') {
    return { ...base, intent, reply: "Hello! I'm Pia, your PicAssist assistant. I can explain what PicAssist does, how it works and what it costs. What would you like to know?", suggestions: STARTER_QUESTIONS };
  }
  if (intent === 'thanks') {
    return { ...base, intent, reply: "You're most welcome! Is there anything else I can help you with?", suggestions: ['Start a free trial', 'Which businesses is it for?', 'Talk to the team'] };
  }
  if (intent === 'bye') {
    return { ...base, intent, reply: `Thank you for visiting PicAssist! Whenever you're ready, you can [start your free trial](/signup) or write to us at ${CONTACT.email}. Have a lovely day!`, suggestions: [] };
  }
  if (intent === 'human') {
    return { ...base, intent, handoff: true, reply: "Of course. I'm connecting you with our customer care team. Please wait a moment...", suggestions: [] };
  }
  if (intent === 'contact_info') {
    return { ...base, intent, buying: true, reply: "Thank you! Let me note your details so our team can reach you.", suggestions: [] };
  }
  if (intent === 'affirm' || intent === 'deny') {
    return { ...base, intent, reply: intent === 'affirm' ? 'Lovely! What would you like to know next?' : 'No problem at all. Is there something else I can explain?', suggestions: ['How does it work?', 'How much does it cost?', 'What features do I get?'] };
  }
  let hits = retrieve(text);
  if ((!hits.length || hits[0].score < 3) && previous) {
    const merged = retrieve(previous + ' ' + text);
    if (merged.length && merged[0].score >= 3) hits = merged;
  }
  const top = hits[0];
  if (!top || top.score < 3) {
    return {
      ...base, intent, confident: false,
      reply: "I'm sorry, I'm not completely sure about that one, and I don't want to guess. Could you put it another way? Or I can connect you with our team.",
      suggestions: ['What is PicAssist?', 'How much does it cost?', 'Talk to the team'],
    };
  }
  const opener = top.score >= 99 ? '' : pick(OPENERS, text) + ' ';
  return {
    ...base, intent, topic: top.entry.id, buying: !!top.entry.buying,
    reply: opener + top.entry.a,
    suggestions: top.entry.follow,
  };
}

/** The knowledge base as plain text, for the AI model's context. */
export function kbAsContext(ids?: string[]): string {
  const list = ids ? KB.filter((e) => ids.includes(e.id)) : KB;
  return list.map((e) => `### ${e.title} [${e.id}]\n${e.a}`).join('\n\n');
}
