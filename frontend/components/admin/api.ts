'use client';

/** Calls the admin API with the session cookie; on 401 sends the browser to the sign-in screen. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    method: init.method || 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const j = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401 && path !== '/auth') {
    const next = encodeURIComponent(location.pathname + location.search);
    location.href = `/superadmin/login?next=${next}`;
  }
  if (!res.ok) throw new Error(j.error || `Error ${res.status}`);
  return j;
}

export type Channel = 'wishper' | 'meta';
export type TenantStatus = 'trial' | 'active' | 'suspended';
export type Plan = 'starter' | 'growth' | 'pro';

export type Shop = {
  name?: string; address?: string; mapsUrl?: string; hours?: string; upiId?: string; reviewUrl?: string;
  ownerPhones?: string[]; riderPhones?: string[]; pickupSlots?: string[]; closedDays?: number[];
};

export type Tenant = {
  id: string; businessName: string; template: string; ownerName: string; ownerEmail: string; ownerPhone: string; city: string; gstin: string;
  plan: Plan; status: TenantStatus; trialEndsAt: string | null; paidUntil: string | null;
  channel: 'default' | Channel; whatsappNumber: string; wishperSession: string; metaPhoneNumberId: string;
  shop: Shop; notes: string; createdAt: string; updatedAt: string; lastActivityAt: string | null;
};

export type TenantStats = { orders: number; orders30: number; ordersToday: number; open: number; customers: number; revenue30: number };
export type Day = { day: string; in: number; out: number; err: number; orders: number };
export type LogEntry = { at: string; dir: 'in' | 'out' | 'error'; channel: Channel; phone: string; text: string; tenant?: string; tenantName?: string };
export type Status = {
  storage: 'redis' | 'memory';
  wishper: { ready: boolean; base: string; defaultSession: string; secret: boolean };
  meta: { ready: boolean; defaultPhoneId: string; verifyToken: boolean; appSecret: boolean };
  webhooks: { wishper: string; meta: string };
};
export type AdminUser = { username: string; name: string; role: 'owner' | 'admin'; createdAt: string; lastLoginAt: string | null };
