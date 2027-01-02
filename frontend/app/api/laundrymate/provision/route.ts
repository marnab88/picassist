import { NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { createTenant, tenantForLaundryMate, updateTenant, type Tenant } from '@/lib/live/tenants';
import { readConnectionKey, registerCallback } from '@/lib/live/laundrymate';
import { siteOrigin } from '@/lib/live/admin';
import { logSystem } from '@/lib/live/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * A LaundryMate shop claiming its place on PicAssist.
 *
 * A laundry owner signing up for LaundryMate has never heard of PicAssist and
 * should not have to: they tick "WhatsApp" and a bot exists. So LaundryMate
 * calls here the moment a shop is created, and everything the two systems
 * need to know about each other is settled between the machines.
 *
 * Machine-to-machine, so it cannot use the admin session the rest of the
 * admin API uses. It carries its own shared secret instead, and that secret
 * only buys this one thing: creating or updating the shop it names.
 */

type Body = {
  laundrymate_tenant_id?: string;
  key?: string;
  business_name?: string;
  owner_name?: string;
  owner_email?: string;
  owner_phone?: string;
  city?: string;

  /** Set once the shop has its own WhatsApp line; absent until then. */
  wishper_session?: string;
  whatsapp_number?: string;
};

function authorised(req: Request): boolean {
  const want = process.env.LAUNDRYMATE_PROVISION_SECRET || '';

  /*
   * An unset secret refuses everything rather than accepting everything.
   * The opposite default would leave tenant creation open to anyone who
   * found the URL on a deployment where the variable was forgotten.
   */
  if (want.length < 16) return false;

  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const h = (v: string) => createHash('sha256').update(v).digest();

  return timingSafeEqual(h(want), h(got));
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'PicAssist LaundryMate provisioning',
    secret: (process.env.LAUNDRYMATE_PROVISION_SECRET || '').length >= 16 ? 'set' : 'not set (calls will be refused)',
  });
}

export async function POST(req: Request) {
  if (!authorised(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const b = (await req.json().catch(() => ({}))) as Body;
  const lmId = (b.laundrymate_tenant_id || '').trim();

  if (!lmId) return NextResponse.json({ error: 'laundrymate_tenant_id is required' }, { status: 400 });
  if (!b.business_name) return NextResponse.json({ error: 'business_name is required' }, { status: 400 });

  const key = readConnectionKey(b.key || '');
  if ('error' in key) return NextResponse.json({ error: key.error }, { status: 400 });

  /*
   * Same shop twice is an ordinary event, not an error: LaundryMate retries
   * this call until it succeeds, and a shop that re-issues its key sends it
   * again. The existing tenant is updated in place, so nobody ends up with
   * two shops and one number.
   */
  const existing = await tenantForLaundryMate(lmId);

  const fields: Record<string, unknown> = {
    laundrymateUrl: key.url,
    laundrymateToken: key.token,

    // Cleared here and re-earned below: a new key invalidates the old one.
    laundrymateCallbackSecret: '',
    ...(b.wishper_session ? { wishperSession: b.wishper_session } : {}),
    ...(b.whatsapp_number ? { whatsappNumber: b.whatsapp_number } : {}),
  };

  let t: Tenant;

  try {
    t = existing
      ? await updateTenant(existing.id, fields)
      : await createTenant({
        businessName: b.business_name,
        ownerName: b.owner_name || '',
        ownerEmail: b.owner_email || '',
        ownerPhone: b.owner_phone || '',
        city: b.city || '',
        template: 'laundry',
        channel: 'wishper',
        laundrymateTenantId: lmId,
        ...fields,
      }, { origin: 'laundrymate' });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  /*
   * The callback is registered after the tenant exists, because its URL
   * contains the tenant's id. A failure here is reported rather than thrown:
   * the shop can already be answered, it just cannot be told when an order
   * moves, and LaundryMate decides whether that is worth retrying.
   */
  const reg = await registerCallback(key, t.id, siteOrigin());
  const updates = !('error' in reg);

  if (!('error' in reg)) await updateTenant(t.id, { laundrymateCallbackSecret: reg.secret });

  const ready = Boolean(t.wishperSession);

  await logSystem(
    'wishper',
    b.owner_phone || '',
    `${existing ? 'Reconnected' : 'Created'} *${t.businessName}* from LaundryMate`
    + `${updates ? '' : ' (order updates off: ' + (reg as { error: string }).error + ')'}`
    + `${ready ? '' : ' — waiting for a WhatsApp session code'}`,
  );

  return NextResponse.json({
    tenant_id: t.id,
    created: !existing,
    updates,
    ready,
    warning: 'error' in reg ? reg.error : null,
  });
}
