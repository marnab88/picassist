import { NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { tenantForLaundryMate, updateTenant } from '@/lib/live/tenants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * A shop telling us which WhatsApp line is theirs.
 *
 * This is the one piece of the setup that cannot be arranged for them — a
 * WhatsApp number has to be linked by whoever owns the phone. They type the
 * session code into LaundryMate, which sends it here, and from that moment
 * their number routes to their own shop.
 */
function authorised(req: Request): boolean {
  const want = process.env.LAUNDRYMATE_PROVISION_SECRET || '';

  if (want.length < 16) return false;

  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const h = (v: string) => createHash('sha256').update(v).digest();

  return timingSafeEqual(h(want), h(got));
}

export async function POST(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const b = (await req.json().catch(() => ({}))) as {
    laundrymate_tenant_id?: string;
    wishper_session?: string | null;
    whatsapp_number?: string | null;
  };

  const t = await tenantForLaundryMate((b.laundrymate_tenant_id || '').trim());

  if (!t) return NextResponse.json({ error: 'That shop has not been set up here yet' }, { status: 404 });

  /*
   * Empty clears it, which is how a shop releases a number they no longer
   * use. Sending nothing at all leaves it alone.
   */
  const fields: Record<string, unknown> = {};

  if (b.wishper_session !== undefined) fields.wishperSession = b.wishper_session ?? '';
  if (b.whatsapp_number !== undefined) fields.whatsappNumber = b.whatsapp_number ?? '';

  const next = await updateTenant(t.id, fields);

  return NextResponse.json({
    tenant_id: next.id,
    ready: Boolean(next.wishperSession),
  });
}
