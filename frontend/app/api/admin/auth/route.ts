import { NextResponse } from 'next/server';
import { clearCookie, currentAdmin, loginAllowed, needsSetup, publicAdmin, sessionCookie, sessionToken, setupFirstAdmin, verifyLogin, getAdmins } from '@/lib/live/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Who is signed in, and whether the first admin still has to be created. */
export async function GET(req: Request) {
  try {
    const a = await currentAdmin(req);
    return NextResponse.json({ admin: a ? publicAdmin(a) : null, needsSetup: await needsSetup() });
  } catch (e) {
    return NextResponse.json({ admin: null, needsSetup: false, error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { action?: string; username?: string; password?: string; name?: string; setupKey?: string };
  try {
    if (b.action === 'logout') {
      return NextResponse.json({ ok: true }, { headers: { 'Set-Cookie': clearCookie() } });
    }
    if (b.action === 'setup') {
      if (!(await loginAllowed(req))) return NextResponse.json({ error: 'Too many attempts. Try again in 15 minutes.' }, { status: 429 });
      try {
        await setupFirstAdmin(b.setupKey || '', b.username || '', b.name || '', b.password || '');
      } catch (e) {
        await loginAllowed(req, true);
        throw e;
      }
      const a = (await getAdmins())[(b.username || '').trim().toLowerCase()];
      return NextResponse.json({ admin: publicAdmin(a) }, { headers: { 'Set-Cookie': sessionCookie(sessionToken(a)) } });
    }
    // login
    if (!(await loginAllowed(req))) return NextResponse.json({ error: 'Too many failed sign-ins. Try again in 15 minutes.' }, { status: 429 });
    const a = await verifyLogin(b.username || '', b.password || '');
    if (!a) {
      await loginAllowed(req, true);
      return NextResponse.json({ error: 'Wrong username or password' }, { status: 401 });
    }
    return NextResponse.json({ admin: publicAdmin(a) }, { headers: { 'Set-Cookie': sessionCookie(sessionToken(a)) } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
