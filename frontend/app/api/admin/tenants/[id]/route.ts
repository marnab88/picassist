import { NextResponse } from 'next/server';
import { channelStatus, fail, guard, siteOrigin, tenantStats } from '@/lib/live/admin';
import { deleteTenant, effectiveChannel, getPlatform, getTenant, getTenantData, resetTenantData, saveServices, updateTenant } from '@/lib/live/tenants';
import { sendTest, tenantLog } from '@/lib/live/runtime';
import { series } from '@/lib/live/stats';
import { TEMPLATES } from '@/lib/bot/store';
import { readConnectionKey, registerCallback } from '@/lib/live/laundrymate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

async function detail(id: string) {
  const t = await getTenant(id);
  if (!t) return null;
  const [d, p, log, days] = await Promise.all([getTenantData(t), getPlatform(), tenantLog(id, 100), series(14, id)]);
  const tpl = TEMPLATES[t.template];

  /*
   * The shop's token and signing secret stay on the server. The admin screen
   * needs to know whether a connection exists and whether updates can be
   * sent, which is two booleans and a URL — not the credentials themselves.
   */
  const { laundrymateToken: _tok, laundrymateCallbackSecret: _sec, ...safeTenant } = t;

  return {
    tenant: safeTenant,
    laundrymate: { url: t.laundrymateUrl, updates: Boolean(t.laundrymateCallbackSecret) },
    channel: effectiveChannel(t, p),
    platform: p,
    settings: d.settings,
    services: d.services,
    orders: Object.values(d.orders).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 100),
    customers: Object.values(d.customers).map(({ ctx: _c, ...c }) => c).sort((a, b) => ((a.lastInboundAt || '') < (b.lastInboundAt || '') ? 1 : -1)).slice(0, 100),
    stats: tenantStats(d),
    days,
    log,
    template: { key: tpl.key, name: tpl.name, emoji: tpl.emoji, orderWord: tpl.orderWord },
    status: channelStatus(),
  };
}

export async function GET(req: Request, { params }: Ctx) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  const out = await detail((await params).id);
  return out ? NextResponse.json(out) : NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  try {
    await updateTenant(id, (await req.json().catch(() => ({}))) as Record<string, unknown>);
    return NextResponse.json(await detail(id));
  } catch (e) { return fail(e); }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  if (a.role !== 'owner') return fail(new Error('Only the owner can delete a tenant'), 403);
  await deleteTenant((await params).id);
  return NextResponse.json({ ok: true });
}

/**
 * Pair this tenant with a LaundryMate shop from the key its owner was given.
 *
 * Two systems have to learn about each other, and neither owner should be
 * asked to copy three strings in the right order. The key carries where to
 * call and what to call with; the notify URL and its signing secret are
 * settled between the two machines, here.
 */
async function connectLaundryMate(id: string, raw: string) {
  const key = readConnectionKey(raw);
  if ('error' in key) throw new Error(key.error);

  /*
   * The token is saved before the callback is registered, because that call
   * authenticates with it: a shop that pastes a good key and then has the
   * callback fail still ends up able to answer customers, just without
   * status updates, and the button can be pressed again.
   */
  await updateTenant(id, { laundrymateUrl: key.url, laundrymateToken: key.token, laundrymateCallbackSecret: '' });

  /*
   * siteOrigin(), not the request's own origin: on Vercel a request can
   * arrive at a deployment URL that changes with every push, and a callback
   * registered against one of those stops working at the next deploy.
   */
  const reg = await registerCallback(key, id, siteOrigin());

  if ('error' in reg) {
    return { connected: true, updates: false, shop: key.shop, warning: reg.error };
  }

  await updateTenant(id, { laundrymateCallbackSecret: reg.secret });

  return { connected: true, updates: true, shop: key.shop, warning: null };
}

/** Actions: send a test message, clear the tenant's customers and orders, or save service prices. */
export async function POST(req: Request, { params }: Ctx) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  const t = await getTenant(id);
  if (!t) return fail(new Error('Tenant not found'), 404);
  const b = (await req.json().catch(() => ({}))) as { action?: string; to?: string; text?: string; key?: string; services?: { code: string; price: number; active?: boolean; name?: string }[] };
  try {
    if (b.action === 'connect') {
      if (!b.key) throw new Error('Paste the connection key from the shop\'s LaundryMate settings');
      const result = await connectLaundryMate(id, b.key);
      return NextResponse.json({ ...(await detail(id)), connect: result });
    }
    if (b.action === 'disconnect') {
      await updateTenant(id, { laundrymateUrl: '', laundrymateToken: '', laundrymateCallbackSecret: '' });
      return NextResponse.json(await detail(id));
    }
    if (b.action === 'test') {
      if (!b.to) throw new Error('Enter a phone number');
      await sendTest(t, b.to, b.text || `✅ PicAssist test for ${t.businessName}: this WhatsApp channel works.`);
    } else if (b.action === 'reset') {
      await resetTenantData(t);
    } else if (b.action === 'services' && Array.isArray(b.services)) {
      await saveServices(t, b.services);
    } else throw new Error('Unknown action');
    return NextResponse.json(await detail(id));
  } catch (e) { return fail(e); }
}
