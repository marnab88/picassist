import { NextResponse } from 'next/server';
import { channelStatus, fail, guard, tenantStats } from '@/lib/live/admin';
import { deleteTenant, effectiveChannel, getPlatform, getTenant, getTenantData, resetTenantData, saveServices, updateTenant } from '@/lib/live/tenants';
import { sendTest, tenantLog } from '@/lib/live/runtime';
import { series } from '@/lib/live/stats';
import { TEMPLATES } from '@/lib/bot/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

async function detail(id: string) {
  const t = await getTenant(id);
  if (!t) return null;
  const [d, p, log, days] = await Promise.all([getTenantData(t), getPlatform(), tenantLog(id, 100), series(14, id)]);
  const tpl = TEMPLATES[t.template];
  return {
    tenant: t,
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

/** Actions: send a test message, clear the tenant's customers and orders, or save service prices. */
export async function POST(req: Request, { params }: Ctx) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  const t = await getTenant(id);
  if (!t) return fail(new Error('Tenant not found'), 404);
  const b = (await req.json().catch(() => ({}))) as { action?: string; to?: string; text?: string; services?: { code: string; price: number; active?: boolean; name?: string }[] };
  try {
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
