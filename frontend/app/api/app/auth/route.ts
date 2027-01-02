import { NextResponse } from 'next/server';
import { bizCookie, bizToken, changeBizPassword, clearBizCookie, currentBiz, verifyBizLogin } from '@/lib/live/bizauth';
import { loginAllowed } from '@/lib/live/auth';
import { PRESETS } from '@/lib/live/presets';
import { BIZ_LABELS } from '@/lib/live/labels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const c = await currentBiz(req);
    if (!c) return NextResponse.json({ user: null });
    const p = PRESETS[c.tenant.template];
    return NextResponse.json({
      user: c.user,
      tenant: { id: c.tenant.id, businessName: c.tenant.businessName, template: c.tenant.template, status: c.tenant.status, trialEndsAt: c.tenant.trialEndsAt, connected: Boolean(c.tenant.whatsappNumber || c.tenant.wishperSession || c.tenant.metaPhoneNumberId), selfSignup: c.tenant.origin === 'signup', appointment: Boolean(p), label: BIZ_LABELS[c.tenant.template] || c.tenant.template, word: p?.word || 'order', staffWord: p?.staffWord || 'staff' },
    });
  } catch (e) {
    return NextResponse.json({ user: null, error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { action?: string; username?: string; password?: string; current?: string; next?: string };
  if (b.action === 'logout') return NextResponse.json({ ok: true }, { headers: { 'Set-Cookie': clearBizCookie() } });
  if (b.action === 'password') {
    const c = await currentBiz(req);
    if (!c || c.user.impersonatedBy) return NextResponse.json({ error: 'Please sign in' }, { status: 401 });
    try {
      const u = await changeBizPassword(c.user.username, b.current || '', b.next || '');
      return NextResponse.json({ ok: true }, { headers: { 'Set-Cookie': bizCookie(bizToken({ u: u.username, v: u.ver, t: u.tenantId })) } });
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
  }
  if (!(await loginAllowed(req))) return NextResponse.json({ error: 'Too many failed sign-ins. Try again in 15 minutes.' }, { status: 429 });
  const u = await verifyBizLogin(b.username || '', b.password || '');
  if (!u) {
    await loginAllowed(req, true);
    return NextResponse.json({ error: 'Wrong username or password' }, { status: 401 });
  }
  return NextResponse.json({ ok: true }, { headers: { 'Set-Cookie': bizCookie(bizToken({ u: u.username, v: u.ver, t: u.tenantId })) } });
}
