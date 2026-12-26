import { NextResponse, after } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { env } from '@/lib/live/channels';
import { handleInbound, logSystem } from '@/lib/live/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Wishper inbound webhook. Set this URL in Wishper → Webhooks, with the same secret as WISHPER_WEBHOOK_SECRET.
 * Wishper posts { event: "message_received", mobile, push_name, message, wa_message_id, ... } signed with
 * x-signature = HMAC-SHA256(body, secret). We answer at once and send the bot's replies through /v2/send.
 */
type WishperEvent = { event?: string; session_code?: string; mobile?: string; push_name?: string; message?: string; message_type?: string; wa_message_id?: string };

function signed(raw: string, sig: string | null) {
  if (!env.wishperSecret) return true; // no secret configured: accept (set one before going live)
  if (!sig) return false;
  const want = createHmac('sha256', env.wishperSecret).update(raw).digest('hex');
  const a = Buffer.from(want); const b = Buffer.from(sig.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET() {
  return NextResponse.json({ success: true, service: 'PicAssist Wishper webhook', signature: env.wishperSecret ? 'required' : 'not set' });
}

export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get('x-signature');
  if (!signed(raw, sig)) {
    let who = { mobile: '', session_code: '' };
    try { who = { ...who, ...(JSON.parse(raw) as typeof who) }; } catch { /* not JSON */ }
    after(() => logSystem('wishper', who.mobile, `Webhook call rejected: ${sig ? 'its signature does not match WISHPER_WEBHOOK_SECRET on Vercel' : 'Wishper sent no signature, so no secret is saved in Wishper → Webhooks'} (session ${who.session_code || 'unknown'}). Make the two secrets identical and redeploy.`));
    return NextResponse.json({ success: false, message: 'Bad signature' }, { status: 401 });
  }
  let ev: WishperEvent;
  try { ev = JSON.parse(raw) as WishperEvent; } catch { return NextResponse.json({ success: false, message: 'Bad JSON' }, { status: 400 }); }

  if (ev.event && ev.event !== 'message_received') {
    after(() => logSystem('wishper', ev.mobile || '', `Webhook reached PicAssist (event "${ev.event}", session ${ev.session_code || 'unknown'}).`));
  }
  if (ev.event === 'message_received' && ev.mobile && (ev.message || '').trim()) {
    const { mobile, message, wa_message_id, session_code } = ev;
    after(async () => {
      try { await handleInbound('wishper', session_code, mobile, message!, wa_message_id ? `w:${wa_message_id}` : undefined); }
      catch (e) { console.error('PicAssist wishper webhook', e); }
    });
  }
  // No "whatsapp" actions in the reply: replies go out directly, without Wishper's 6–15 s queue delay.
  return NextResponse.json({ success: true });
}
