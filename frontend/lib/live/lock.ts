/** One writer at a time per tenant: every change to a tenant's bookings, leads, inbox or jobs runs inside this lock. */
import { kv } from './kv';
import { TK } from './tenants';

export class BusyError extends Error {
  status = 409;
  constructor() { super('This shop is busy saving another change. Please try again in a moment.'); }
}

export async function withTenantLock<T>(tenantId: string, fn: () => Promise<T>, waitMs = 12000): Promise<T> {
  const token = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const until = Date.now() + waitMs;
  while (!(await kv.lock(TK.lock(tenantId), token, 25000))) {
    if (Date.now() > until) throw new BusyError();
    await new Promise((r) => setTimeout(r, 120 + Math.random() * 120));
  }
  try { return await fn(); } finally { await kv.unlock(TK.lock(tenantId), token).catch(() => {}); }
}
