import { NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { tickAll } from '@/lib/live/followups';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Sends due reminders and follow-ups for every tenant. Called by the GitHub Actions schedule (every 5 minutes) and
 * Vercel cron, both with `Authorization: Bearer <CRON_SECRET>`. Webhooks and app page loads also trigger it.
 */
export async function GET(req: Request) {
  const want = process.env.CRON_SECRET || '';
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const h = (s: string) => createHash('sha256').update(s).digest();
  if (want.length < 8 || !timingSafeEqual(h(want), h(got))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json(await tickAll({ force: true }));
}
