import { NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { kvPersistent } from '@/lib/live/kv';
import { channelReady, env } from '@/lib/live/channels';
import { getConfig, getData, recentLog, saveConfig, sendTest, type LiveConfig } from '@/lib/live/runtime';
import { TEMPLATES } from '@/lib/bot/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Super admin API for the live pilot. Every call needs header x-admin-key = SUPERADMIN_KEY (set on Vercel). */
function authorised(req: Request) {
  const want = process.env.SUPERADMIN_KEY || '';
  const got = req.headers.get('x-admin-key') || '';
  if (want.length < 8) return false;
  const h = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(h(want), h(got));
}

const deny = () => NextResponse.json({ error: process.env.SUPERADMIN_KEY ? 'Wrong admin key' : 'SUPERADMIN_KEY is not set on Vercel' }, { status: 401 });

async function snapshot() {
  const config = await getConfig();
  const data = await getData(config);
  const origin = process.env.NEXT_PUBLIC_SITE_URL || 'https://picassist.vercel.app';
  return {
    config,
    settings: data.settings,
    services: data.services,
    orders: Object.values(data.orders).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 30),
    customers: Object.keys(data.customers).length,
    log: await recentLog(60),
    templates: Object.values(TEMPLATES).map((t) => ({ key: t.key, name: t.name, emoji: t.emoji })),
    status: {
      storage: kvPersistent ? 'redis' : 'memory',
      wishper: { ready: channelReady('wishper'), base: env.wishperBase, session: env.wishperSession || '(first connected)', secret: Boolean(env.wishperSecret) },
      meta: { ready: channelReady('meta'), verifyToken: Boolean(env.metaVerify), appSecret: Boolean(env.metaAppSecret) },
      webhooks: { wishper: `${origin}/api/wishper/webhook`, meta: `${origin}/api/whatsapp/webhook` },
    },
  };
}

export async function GET(req: Request) {
  if (!authorised(req)) return deny();
  return NextResponse.json(await snapshot());
}

export async function POST(req: Request) {
  if (!authorised(req)) return deny();
  const body = (await req.json().catch(() => ({}))) as {
    action?: 'save' | 'test' | 'reset';
    config?: Partial<LiveConfig>;
    to?: string; text?: string;
  };
  try {
    if (body.action === 'test') {
      if (!body.to) return NextResponse.json({ error: 'Phone number required' }, { status: 400 });
      await sendTest(body.to, body.text || '✅ Test message from PicAssist');
    } else if (body.action === 'reset') {
      const cur = await getConfig();
      await saveConfig(cur, { resetAll: true });
    } else {
      const cur = await getConfig();
      const next: LiveConfig = {
        ...cur,
        ...(body.config || {}),
        channel: body.config?.channel === 'meta' ? 'meta' : body.config?.channel === 'wishper' ? 'wishper' : cur.channel,
        shop: { ...cur.shop, ...(body.config?.shop || {}) },
        updatedAt: cur.updatedAt,
      };
      if (!TEMPLATES[next.template]) next.template = cur.template;
      await saveConfig(next, { resetServices: next.template !== cur.template });
    }
    return NextResponse.json(await snapshot());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
