import { NextResponse, after } from 'next/server';
import { deliverStatusPush, logSystem } from '@/lib/live/runtime';
import { isLaundryMate, pushSignatureValid, type StatusPush } from '@/lib/live/laundrymate';
import { getTenant } from '@/lib/live/tenants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * LaundryMate telling us one of its orders has moved.
 *
 * Set this URL on the shop's bot connection:
 *   php artisan bot:issue-token "<shop>" --callback=https://<host>/api/laundrymate/notify/<tenant>
 *
 * Signed with HMAC-SHA256 over the exact body, using the callback secret that
 * command prints. The tenant is in the path rather than the body so a push for
 * a shop we do not have is refused before anything is parsed.
 */
export async function GET() {
  return NextResponse.json({ ok: true, service: 'PicAssist LaundryMate status webhook' });
}

export async function POST(req: Request, ctx: { params: Promise<{ tenant: string }> }) {
  const { tenant: id } = await ctx.params;
  const raw = await req.text();

  const t = await getTenant(id);

  if (!t || !isLaundryMate(t)) {
    after(() => logSystem('wishper', '', `LaundryMate push for unknown or unlinked shop "${id}".`));

    return NextResponse.json({ ok: false, message: 'Unknown shop' }, { status: 404 });
  }

  if (!pushSignatureValid(t, raw, req.headers.get('x-laundrymate-signature'))) {
    /*
     * One message for a wrong signature and a missing secret alike. The
     * caller learns only that it was not accepted, which is all it needs;
     * the shop's own log says which of the two it was.
     */
    after(() => logSystem('wishper', '', t.laundrymateCallbackSecret
      ? `LaundryMate push for ${t.businessName} rejected: signature does not match the callback secret.`
      : `LaundryMate push for ${t.businessName} rejected: no callback secret is saved on this shop.`));

    return NextResponse.json({ ok: false, message: 'Bad signature' }, { status: 401 });
  }

  let push: StatusPush;
  try { push = JSON.parse(raw) as StatusPush; } catch {
    return NextResponse.json({ ok: false, message: 'Bad JSON' }, { status: 400 });
  }

  if (push.event !== 'order.status' || !push.order?.code || !push.customer?.phone) {
    return NextResponse.json({ ok: false, message: 'Unsupported payload' }, { status: 422 });
  }

  /*
   * Answered before the message is sent. LaundryMate queues these behind a
   * counter screen and retries a call it gets no answer to, so holding the
   * connection open while WhatsApp is slow earns a duplicate push rather than
   * a faster customer. The send is deduplicated on the step, so a retry that
   * does arrive costs nothing.
   */
  after(async () => {
    try {
      await deliverStatusPush(t, push);
    } catch (e) {
      console.error('PicAssist laundrymate notify', e);
    }
  });

  return NextResponse.json({ ok: true });
}
