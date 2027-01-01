/**
 * Sign-in for business users (the tenant's own team): admin, receptionist and staff. Separate from super admin.
 * Users live in Redis with scrypt-hashed passwords; a signed HttpOnly cookie carries the session. A super admin can
 * open a tenant's app for managed support; that session is marked and expires after 2 hours.
 */
import { NextResponse } from 'next/server';
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { kv } from './kv';
import { checkPassword, currentAdmin, validUsername } from './auth';
import { getTenant, type Tenant } from './tenants';

export type BizRole = 'admin' | 'receptionist' | 'staff';
export type BizUser = {
  username: string; name: string; role: BizRole; tenantId: string; staffId: string | null; phone: string;
  hash: string; salt: string; ver: number; active: boolean; createdAt: string; lastLoginAt: string | null;
};
export type PublicBizUser = Omit<BizUser, 'hash' | 'salt' | 'ver'> & { impersonatedBy?: string };

const K = 'pa:busers';
export const BIZ_COOKIE = 'pa_biz';
const HOURS = 12;

const secret = () => {
  const s = process.env.ADMIN_SESSION_SECRET || process.env.SUPERADMIN_KEY || '';
  if (s.length < 8) throw new Error('Set SUPERADMIN_KEY (at least 8 characters) on Vercel');
  return `${s}:biz`;
};
const hashPw = (pw: string, salt: string) => scryptSync(pw, salt, 64).toString('hex');
const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const sign = (body: string) => createHmac('sha256', secret()).update(body).digest('base64url');

export const publicBiz = ({ hash: _h, salt: _s, ver: _v, ...rest }: BizUser): PublicBizUser => rest;

export async function allBizUsers(): Promise<Record<string, BizUser>> { return (await kv.get<Record<string, BizUser>>(K)) || {}; }
export async function tenantUsers(tenantId: string) {
  return Object.values(await allBizUsers()).filter((u) => u.tenantId === tenantId).map(publicBiz).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** True when the username belongs to a business user or a super admin. */
export async function usernameTaken(username: string) {
  const u = username.trim().toLowerCase();
  return Boolean((await allBizUsers())[u] || (await kv.get<Record<string, unknown>>('pa:admins'))?.[u]);
}

export async function createBizUser(tenantId: string, input: { username: string; name: string; password: string; role: BizRole; staffId?: string | null; phone?: string }) {
  const u = input.username.trim().toLowerCase();
  if (!validUsername(u)) throw new Error('Username: 3–32 characters, letters, numbers, dot, dash or underscore');
  const pwErr = checkPassword(input.password);
  if (pwErr) throw new Error(pwErr);
  if (!['admin', 'receptionist', 'staff'].includes(input.role)) throw new Error('Pick a role');
  const all = await allBizUsers();
  if (all[u] || (await kv.get<Record<string, unknown>>('pa:admins'))?.[u]) throw new Error('That username is taken');
  const salt = randomBytes(16).toString('hex');
  all[u] = {
    username: u, name: input.name.trim().slice(0, 60) || u, role: input.role, tenantId, staffId: input.staffId || null, phone: (input.phone || '').replace(/\D/g, '').slice(0, 15),
    hash: hashPw(input.password, salt), salt, ver: 1, active: true, createdAt: new Date().toISOString(), lastLoginAt: null,
  };
  await kv.set(K, all);
  return publicBiz(all[u]);
}

export async function updateBizUser(tenantId: string, username: string, patch: { name?: string; role?: BizRole; staffId?: string | null; active?: boolean; password?: string; phone?: string }) {
  const all = await allBizUsers();
  const u = all[username];
  if (!u || u.tenantId !== tenantId) throw new Error('User not found');
  if (patch.name !== undefined) u.name = patch.name.trim().slice(0, 60) || u.name;
  if (patch.role && ['admin', 'receptionist', 'staff'].includes(patch.role)) u.role = patch.role;
  if (patch.staffId !== undefined) u.staffId = patch.staffId || null;
  if (patch.phone !== undefined) u.phone = patch.phone.replace(/\D/g, '').slice(0, 15);
  if (patch.active !== undefined) { u.active = patch.active; u.ver += 1; }
  if (patch.password) {
    const err = checkPassword(patch.password);
    if (err) throw new Error(err);
    u.salt = randomBytes(16).toString('hex'); u.hash = hashPw(patch.password, u.salt); u.ver += 1;
  }
  await kv.set(K, all);
  return publicBiz(u);
}

export async function deleteBizUser(tenantId: string, username: string) {
  const all = await allBizUsers();
  if (all[username]?.tenantId !== tenantId) throw new Error('User not found');
  delete all[username];
  await kv.set(K, all);
}

export async function verifyBizLogin(username: string, password: string): Promise<BizUser | null> {
  const all = await allBizUsers();
  const u = all[username.trim().toLowerCase()];
  const cand = hashPw(password, u?.salt || 'no-such-user-salt');
  if (!u || !u.active || !same(cand, u.hash)) return null;
  u.lastLoginAt = new Date().toISOString();
  await kv.set(K, all);
  return u;
}

export async function changeBizPassword(username: string, current: string, next: string) {
  const all = await allBizUsers();
  const u = all[username];
  if (!u || !same(hashPw(current, u.salt), u.hash)) throw new Error('Current password is wrong');
  const err = checkPassword(next);
  if (err) throw new Error(err);
  u.salt = randomBytes(16).toString('hex'); u.hash = hashPw(next, u.salt); u.ver += 1;
  await kv.set(K, all);
  return u;
}

/* ---------- session ---------- */

type Sess = { u: string; v: number; t: string; exp: number; imp?: string };
export function bizToken(s: Omit<Sess, 'exp'>, hours = HOURS) {
  const body = Buffer.from(JSON.stringify({ ...s, exp: Date.now() + hours * 3600e3 })).toString('base64url');
  return `${body}.${sign(body)}`;
}
export const bizCookie = (token: string, hours = HOURS) => `${BIZ_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${hours * 3600}`;
export const clearBizCookie = () => `${BIZ_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

function readCookie(req: Request, name: string) {
  const m = (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return m ? m.slice(name.length + 1) : '';
}

export type BizCtx = { user: PublicBizUser; tenant: Tenant };

export async function currentBiz(req: Request): Promise<BizCtx | null> {
  const [body, sig] = readCookie(req, BIZ_COOKIE).split('.');
  if (!body || !sig) return null;
  try { if (!same(sign(body), sig)) return null; } catch { return null; }
  let s: Sess;
  try { s = JSON.parse(Buffer.from(body, 'base64url').toString()) as Sess; } catch { return null; }
  if (!s.exp || s.exp < Date.now()) return null;
  const tenant = await getTenant(s.t);
  if (!tenant) return null;
  if (s.imp) {
    // super admin support session: still needs a valid super admin sign-in
    const a = await currentAdmin(req).catch(() => null);
    if (!a || a.username !== s.imp) return null;
    return { tenant, user: { username: `support:${a.username}`, name: `${a.name} (PicAssist support)`, role: 'admin', tenantId: tenant.id, staffId: null, phone: '', active: true, createdAt: '', lastLoginAt: null, impersonatedBy: a.username } };
  }
  const u = (await allBizUsers())[s.u];
  if (!u || !u.active || u.ver !== s.v || u.tenantId !== s.t) return null;
  return { tenant, user: publicBiz(u) };
}

/** Route guard: the signed-in business user, optionally limited to some roles. */
export async function bizGuard(req: Request, roles?: BizRole[]): Promise<BizCtx | NextResponse> {
  try {
    const c = await currentBiz(req);
    if (!c) return NextResponse.json({ error: 'Please sign in' }, { status: 401 });
    if (roles && !roles.includes(c.user.role)) return NextResponse.json({ error: 'Your role cannot do this' }, { status: 403 });
    return c;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export const actor = (c: BizCtx) => c.user.impersonatedBy ? `support:${c.user.impersonatedBy}` : c.user.username;
