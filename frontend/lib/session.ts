/**
 * The signed-in user and business, kept in the browser.
 * With the Laravel API the token is the source of truth; in demo mode (no backend) this is all there is.
 */
export type Faq = { q: string; a: string };

export type Session = {
  name: string;
  email: string;
  phone?: string;
  avatar?: string | null;
  viaGoogle?: boolean;
  business: string;
  industry: string;
  industryOther?: string | null;
  city?: string | null;
  plan: string; // starter | growth | pro
  whatsapp?: string | null;
  whatsappConnected?: boolean;
  website?: string | null;
  languages: string[];
  opensAt?: string | null;
  closesAt?: string | null;
  trialEndsAt: string; // ISO date
  faqs?: Faq[];
  tested?: boolean;
  teamInvited?: boolean;
  token?: string;
};

const KEY = 'picassist_session';
const ACCOUNTS = 'picassist_demo_accounts'; // demo mode: remembers signed-up accounts so logging in again works

function stores(): Storage[] {
  try {
    return [localStorage, sessionStorage];
  } catch {
    return [];
  }
}

export function getSession(): Session | null {
  for (const s of stores()) {
    try {
      const raw = s.getItem(KEY);
      if (raw) return JSON.parse(raw) as Session;
    } catch { /* ignore broken data */ }
  }
  return null;
}

export function saveSession(session: Session, remember = true) {
  const [local, temp] = stores();
  try {
    (remember ? local : temp)?.setItem(KEY, JSON.stringify(session));
    (remember ? temp : local)?.removeItem(KEY);
    if (session.token) (remember ? local : temp)?.setItem('picassist_token', session.token);
    rememberAccount(session);
  } catch { /* storage blocked */ }
}

export function updateSession(patch: Partial<Session>): Session | null {
  const current = getSession();
  if (!current) return null;
  const next = { ...current, ...patch };
  const inLocal = (() => { try { return !!localStorage.getItem(KEY); } catch { return true; } })();
  saveSession(next, inLocal);
  return next;
}

export function clearSession() {
  for (const s of stores()) {
    try {
      s.removeItem(KEY);
      s.removeItem('picassist_token');
    } catch { /* ignore */ }
  }
}

export function getToken(): string | null {
  for (const s of stores()) {
    try {
      const t = s.getItem('picassist_token');
      if (t) return t;
    } catch { /* ignore */ }
  }
  return null;
}

function rememberAccount(session: Session) {
  try {
    const all = JSON.parse(localStorage.getItem(ACCOUNTS) || '{}') as Record<string, Session>;
    const { token: _token, ...rest } = session;
    void _token;
    all[session.email.toLowerCase()] = rest;
    localStorage.setItem(ACCOUNTS, JSON.stringify(all));
  } catch { /* ignore */ }
}

/** Demo mode: the account signed up on this browser with this email, if any. */
export function findDemoAccount(email: string): Session | null {
  try {
    const all = JSON.parse(localStorage.getItem(ACCOUNTS) || '{}') as Record<string, Session>;
    return all[email.toLowerCase()] || null;
  } catch {
    return null;
  }
}

export function trialEnd(days = 14): string {
  return new Date(Date.now() + days * 86400000).toISOString();
}

export function daysLeft(iso: string): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));
}

/** A session for someone who logs in on a browser that has never seen their signup (demo mode only). */
export function demoSessionFor(email: string, name?: string, avatar?: string | null): Session {
  const local = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\d+/g, '').trim();
  const guess = name || local.replace(/\b\w/g, (c) => c.toUpperCase()) || 'there';
  return {
    name: guess,
    email,
    avatar: avatar ?? null,
    business: `${guess.split(' ')[0]}'s business`,
    industry: 'clinic',
    plan: 'growth',
    languages: ['English', 'Hindi'],
    opensAt: '10:00',
    closesAt: '20:00',
    trialEndsAt: trialEnd(),
  };
}
