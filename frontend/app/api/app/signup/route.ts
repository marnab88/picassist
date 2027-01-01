import { NextResponse } from 'next/server';
import { kv } from '@/lib/live/kv';
import { checkPassword, clientIp, validUsername } from '@/lib/live/auth';
import { bizCookie, bizToken, createBizUser, usernameTaken } from '@/lib/live/bizauth';
import { TK, createTenant, deleteTenant, getPlatform } from '@/lib/live/tenants';
import { normalizePhone } from '@/lib/bot/engine';
import { BIZ_LABELS } from '@/lib/live/labels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Business types offered on the public sign-up form. */
const SIGNUP_TYPES = ['clinic', 'coaching', 'realestate', 'salon', 'gym', 'laundry', 'grocery', 'vegetables', 'other'] as const;

const bad = (error: string, field?: string, status = 400) => NextResponse.json({ error, field }, { status });
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/**
 * Self-service sign-up: creates a 14-day trial business (template, owner, WhatsApp number for alerts) and its first
 * admin login, then signs the owner in. The WhatsApp bot number is connected later by the PicAssist team, so a new
 * sign-up never receives customer messages until its own session / number id is set.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof b.website === 'string' && b.website) return NextResponse.json({ ok: true }); // honeypot: bots fill every field

  const rl = `pa:rl:signup:${clientIp(req)}`;
  if (Number((await kv.mgetRaw([rl]))[0] || 0) >= 5) return bad('Too many sign-ups from this network. Please try again in an hour or WhatsApp us.', undefined, 429);

  const businessName = str(b.businessName, 80);
  const type = str(b.type, 20);
  const ownerName = str(b.ownerName, 60);
  const phone = normalizePhone(str(b.phone, 20));
  const email = str(b.email, 120).toLowerCase();
  const city = str(b.city, 60);
  const username = str(b.username, 32).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';

  if (businessName.length < 2) return bad('Please enter your business name', 'businessName');
  if (!(SIGNUP_TYPES as readonly string[]).includes(type)) return bad('Please pick your type of business', 'type');
  if (ownerName.length < 2) return bad('Please enter your name', 'ownerName');
  if (!/^\d{10,15}$/.test(phone)) return bad('Please enter a valid WhatsApp number with country code, e.g. 91 98765 43210', 'phone');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return bad('That email address does not look right', 'email');
  if (!validUsername(username)) return bad('Username: 3–32 characters, letters, numbers, dot, dash or underscore', 'username');
  const pwErr = checkPassword(password);
  if (pwErr) return bad(pwErr, 'password');
  if (b.agree !== true) return bad('Please tick the box to continue', 'agree');
  if (await usernameTaken(username)) return bad('That username is taken. Try another one.', 'username');

  await kv.incr(rl, 3600);
  const tenant = await createTenant({
    businessName, template: type, ownerName, ownerEmail: email, ownerPhone: phone, city, status: 'trial', plan: 'starter',
    shop: { ownerPhones: [phone] },
    notes: `Self sign-up on ${new Date().toISOString().slice(0, 10)}. WhatsApp bot number not connected yet.`,
  }, { origin: 'signup' });

  let user;
  try {
    user = await createBizUser(tenant.id, { username, name: ownerName, password, role: 'admin', phone });
  } catch (e) {
    await deleteTenant(tenant.id).catch(() => {});
    return bad((e as Error).message, 'username');
  }

  const p = await getPlatform().catch(() => null);
  await kv.push(TK.globalLog, {
    at: new Date().toISOString(), dir: 'in', channel: p?.defaultChannel || 'wishper', phone,
    text: `🆕 New business signed up: ${businessName} (${BIZ_LABELS[type] || type}, ${city || 'city not given'}). Connect its WhatsApp number.`,
    tenant: tenant.id, tenantName: businessName,
  }, 300).catch(() => {});

  return NextResponse.json({ ok: true, tenant: { id: tenant.id, businessName } }, {
    headers: { 'Set-Cookie': bizCookie(bizToken({ u: user.username, v: 1, t: tenant.id })) },
  });
}

/** Live username check for the form. */
export async function GET(req: Request) {
  const u = (new URL(req.url).searchParams.get('username') || '').trim().toLowerCase();
  if (!validUsername(u)) return NextResponse.json({ available: false, reason: 'format' });
  return NextResponse.json({ available: !(await usernameTaken(u)) });
}
