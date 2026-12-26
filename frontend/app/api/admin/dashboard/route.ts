import { NextResponse } from 'next/server';
import { channelStatus, guard, tenantStats } from '@/lib/live/admin';
import { getPlatform, getTenantData, listTenants, PLANS } from '@/lib/live/tenants';
import { globalLog } from '@/lib/live/runtime';
import { series } from '@/lib/live/stats';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const a = await guard(req);
  if (a instanceof NextResponse) return a;
  const [tenants, platform, days, log] = await Promise.all([listTenants(), getPlatform(), series(14), globalLog(25)]);
  const withStats = await Promise.all(tenants.map(async (t) => ({ t, s: tenantStats(await getTenantData(t)) })));
  const count = (st: string) => tenants.filter((t) => t.status === st).length;
  const mrr = tenants.filter((t) => t.status === 'active').reduce((s, t) => s + PLANS[t.plan].price, 0);
  const now = Date.now();
  const trialsEnding = tenants
    .filter((t) => t.status === 'trial' && t.trialEndsAt && Date.parse(t.trialEndsAt) - now < 4 * 864e5)
    .map((t) => ({ id: t.id, businessName: t.businessName, trialEndsAt: t.trialEndsAt }));
  return NextResponse.json({
    totals: {
      tenants: tenants.length, active: count('active'), trial: count('trial'), suspended: count('suspended'), mrr,
      orders30: withStats.reduce((s, x) => s + x.s.orders30, 0),
      ordersToday: withStats.reduce((s, x) => s + x.s.ordersToday, 0),
      customers: withStats.reduce((s, x) => s + x.s.customers, 0),
      revenue30: withStats.reduce((s, x) => s + x.s.revenue30, 0),
    },
    days,
    top: withStats.sort((x, y) => y.s.orders30 - x.s.orders30).slice(0, 5).map(({ t, s }) => ({ id: t.id, businessName: t.businessName, template: t.template, status: t.status, ...s })),
    recent: tenants.slice(0, 5).map((t) => ({ id: t.id, businessName: t.businessName, template: t.template, status: t.status, plan: t.plan, createdAt: t.createdAt })),
    trialsEnding,
    log,
    platform,
    status: channelStatus(),
  });
}
