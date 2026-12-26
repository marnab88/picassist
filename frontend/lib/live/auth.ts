/**
 * Super admin sign-in: usernames and scrypt-hashed passwords in Redis, a signed HttpOnly session cookie,
 * and a login rate limit. The very first admin is created on /superadmin/login with the SUPERADMIN_KEY setup code.
 */
import { createHmac, randomBytes, scryptSync, timingSafeEqual, createHash } from 'crypto';
import { kv } from './kv';

export type Role = 'owner' | 'admin';
export type Admin = { username: string; name: string; role: Role; hash: string; salt: string; ver: number; createdAt: string; lastLoginAt: string | null };
export type PublicAdmin = Omit<Admin, 'hash' | 'salt' | 'ver'>;

const K_ADMINS = 'pa:admins';
export const COOKIE = 'pa_admin';
const SESSION_HOURS = 12;

function secret() {
  const s = process.env.ADMIN_SESSION_SECRET || process.env.SUPERADMIN_KEY || '';
  if (s.length < 8) throw new Error('Set SUPERADMIN_KEY (at least 8 characters) on Vercel');
  return s;
}

const hashPw = (pw: string, salt: string) => scryptSync(pw, salt, 64).toString('hex');
const same = (a: string, b: string) => {
  const h = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(h(a), h(b));
};

export const publicAdmin = ({ hash: _h, salt: _s, ver: _v, ...rest }: Admin): PublicAdmin => rest;

export async function getAdmins(): Promise<Record<string, Admin>> { return (await kv.get<Record<string, Admin>>(K_ADMINS)) || {}; }
export async function needsSetup() { return Object.keys(await getAdmins()).length === 0; }

export function validUsername(u: string) { return /^[a-z0-9._-]{3,32}$/.test(u); }
export function checkPassword(pw: string) {
  if (pw.length < 8) return 'Password must be at least 8 characters';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number';
  return '';
}

export async function createAdmin(username: string, name: string, password: string, role: Role) {
  const u = username.trim().toLowerCase();
  if (!validUsername(u)) throw new Error('Username: 3–32 characters, letters, numbers, dot, dash or underscore');
  const pwErr = checkPassword(password);
  if (pwErr) throw new Error(pwErr);
  const all = await getAdmins();
  if (all[u]) throw new Error('That username is taken');
  const salt = randomBytes(16).toString('hex');
  all[u] = { username: u, name: name.trim().slice(0, 60) || u, role, hash: hashPw(password, salt), salt, ver: 1, createdAt: new Date().toISOString(), lastLoginAt: null };
  await kv.set(K_ADMINS, all);
  return publicAdmin(all[u]);
}

export async function setupFirstAdmin(setupKey: string, username: string, name: string, password: string) {
  if (!(await needsSetup())) throw new Error('Setup is already done. Sign in instead.');
  if (!process.env.SUPERADMIN_KEY || !same(setupKey, process.env.SUPERADMIN_KEY)) throw new Error('Wrong setup key');
  return createAdmin(username, name, password, 'owner');
}

export async function verifyLogin(username: string, password: string): Promise<Admin | null> {
  const all = await getAdmins();
  const a = all[username.trim().toLowerCase()];
  const candidate = hashPw(password, a?.salt || 'no-such-user-salt');
  if (!a || !same(candidate, a.hash)) return null;
  a.lastLoginAt = new Date().toISOString();
  await kv.set(K_ADMINS, all);
  return a;
}

export async function changePassword(username: string, current: string, next: string) {
  const all = await getAdmins();
  const a = all[username];
  if (!a || !same(hashPw(current, a.salt), a.hash)) throw new Error('Current password is wrong');
  const pwErr = checkPassword(next);
  if (pwErr) throw new Error(pwErr);
  a.salt = randomBytes(16).toString('hex');
  a.hash = hashPw(next, a.salt);
  a.ver += 1; // signs out every other session
  await kv.set(K_ADMINS, all);
  return a;
}

export async function removeAdmin(by: Admin, username: string) {
  if (by.role !== 'owner') throw new Error('Only the owner can remove admins');
  if (username === by.username) throw new Error('You cannot remove yourself');
  const all = await getAdmins();
  delete all[username];
  await kv.set(K_ADMINS, all);
}

/* ---------- session cookie ---------- */

const b64 = (s: string) => Buffer.from(s).toString('base64url');
const sign = (body: string) => createHmac('sha256', secret()).update(body).digest('base64url');

export function sessionToken(a: Admin) {
  const body = b64(JSON.stringify({ u: a.username, v: a.ver, exp: Date.now() + SESSION_HOURS * 3600e3 }));
  return `${body}.${sign(body)}`;
}

export function sessionCookie(token: string) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

function readCookie(req: Request) {
  const raw = req.headers.get('cookie') || '';
  const m = raw.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return m ? m.slice(COOKIE.length + 1) : '';
}

/** The signed-in admin, or null. */
export async function currentAdmin(req: Request): Promise<Admin | null> {
  const tok = readCookie(req);
  const [body, sig] = tok.split('.');
  if (!body || !sig) return null;
  let good = false;
  try { good = same(sign(body), sig); } catch { return null; }
  if (!good) return null;
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString()) as { u: string; v: number; exp: number };
    if (!s.exp || s.exp < Date.now()) return null;
    const a = (await getAdmins())[s.u];
    return a && a.ver === s.v ? a : null;
  } catch { return null; }
}

/* ---------- rate limit ---------- */

export function clientIp(req: Request) {
  return (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
}
/** Counts a failed sign-in; true while the IP is still allowed to try (10 per 15 minutes). */
export async function loginAllowed(req: Request, failed = false) {
  const k = `pa:rl:login:${clientIp(req)}`;
  if (failed) await kv.incr(k, 900);
  const n = Number((await kv.mgetRaw([k]))[0] || 0);
  return n < 10;
}
