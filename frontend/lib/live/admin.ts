/** Shared helpers for the super admin API routes. */
import { NextResponse } from 'next/server';
import type { BotData } from '../bot/store';
import { currentAdmin, type Admin } from './auth';
import { kvPersistent } from './kv';
import { channelReady, env } from './channels';
import { dayKey } from './stats';
import type { Tenant } from './tenants';

export async function guard(req: Request): Promise<Admin | NextResponse> {
  try {
    const a = await currentAdmin(req);
    return a || NextResponse.json({ error: 'Please sign in' }, { status: 401 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export const fail = (e: unknown, status = 400) => NextResponse.json({ error: (e as Error).message || String(e) }, { status });

export function siteOrigin() { return (process.env.NEXT_PUBLIC_SITE_URL || 'https://picassist.vercel.app').replace(/\/$/, ''); }

export function channelStatus() {
  const o = siteOrigin();
  return {
    storage: kvPersistent ? 'redis' : 'memory',
    wishper: { ready: channelReady('wishper'), base: env.wishperBase, defaultSession: env.wishperSession, secret: Boolean(env.wishperSecret) },
    meta: { ready: channelReady('meta'), defaultPhoneId: env.metaPhoneId, verifyToken: Boolean(env.metaVerify), appSecret: Boolean(env.metaAppSecret) },
    webhooks: { wishper: `${o}/api/wishper/webhook`, meta: `${o}/api/whatsapp/webhook` },
  };
}

export type TenantStats = { orders: number; orders30: number; ordersToday: number; open: number; customers: number; revenue30: number };

export function tenantStats(d: BotData): TenantStats {
  const now = Date.now();
  const today = dayKey();
  const orders = Object.values(d.orders);
  const recent = orders.filter((o) => now - Date.parse(o.createdAt) < 30 * 864e5);
  return {
    orders: orders.length,
    orders30: recent.length,
    ordersToday: orders.filter((o) => dayKey(new Date(o.createdAt)) === today).length,
    open: orders.filter((o) => !['delivered', 'collected', 'completed', 'cancelled'].includes(o.status)).length,
    customers: Object.keys(d.customers).length,
    revenue30: recent.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + (o.amount || 0), 0),
  };
}

export const tenantRow = (t: Tenant, s: TenantStats) => ({ ...t, stats: s });
