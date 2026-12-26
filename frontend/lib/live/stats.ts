/** Daily counters (India time) for the admin dashboard: messages in/out, errors and new orders, overall and per tenant. */
import { kv } from './kv';

export type Metric = 'in' | 'out' | 'err' | 'orders';
const IST_MS = 330 * 60 * 1000;

export function dayKey(d = new Date()) { return new Date(d.getTime() + IST_MS).toISOString().slice(0, 10); }
export function lastDays(n: number) {
  const out: string[] = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(new Date(now - i * 864e5)));
  return out;
}
const key = (day: string, scope: string, m: Metric) => `pa:st:${day}:${scope}:${m}`;

export async function bump(m: Metric, tenant?: string) {
  const day = dayKey();
  const ttl = 120 * 86400;
  await kv.incr(key(day, 'all', m), ttl);
  if (tenant) await kv.incr(key(day, tenant, m), ttl);
}

/** { day: { in, out, err, orders } } for the last n days. */
export async function series(n: number, scope = 'all') {
  const days = lastDays(n);
  const metrics: Metric[] = ['in', 'out', 'err', 'orders'];
  const keys = days.flatMap((d) => metrics.map((m) => key(d, scope, m)));
  const vals = await kv.mgetRaw(keys);
  return days.map((d, i) => {
    const row: Record<Metric, number> = { in: 0, out: 0, err: 0, orders: 0 };
    metrics.forEach((m, j) => { row[m] = Number(vals[i * metrics.length + j] || 0); });
    return { day: d, ...row };
  });
}
