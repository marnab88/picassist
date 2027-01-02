import { NextResponse, after } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { env } from '@/lib/live/channels';
import { handleInbound } from '@/lib/live/runtime';
import type { InMessage } from '@/lib/bot/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Meta WhatsApp Cloud API webhook, used once the channel is switched to "meta" in /superadmin. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get('hub.mode') === 'subscribe' && env.metaVerify && u.searchParams.get('hub.verify_token') === env.metaVerify) {
    return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

type MetaMsg = {
  from: string; id: string; type: string;
  referral?: { source_id?: string; source_url?: string; headline?: string };
  text?: { body: string };
  interactive?: { type: string; button_reply?: { id: string; title?: string }; list_reply?: { id: string; title?: string } };
  button?: { text: string };
  location?: { latitude: number; longitude: number; address?: string; name?: string };
};

function toEngine(m: MetaMsg): InMessage | null {
  if (m.type === 'text' && m.text) return { type: 'text', text: m.text.body };
  if (m.type === 'button' && m.button) return { type: 'text', text: m.button.text };
  if (m.type === 'interactive' && m.interactive) {
    const r = m.interactive.button_reply || m.interactive.list_reply;
    return r ? { type: 'button', id: r.id, title: r.title } : null;
  }
  if (m.type === 'location' && m.location) {
    return { type: 'location', lat: Number(m.location.latitude), lng: Number(m.location.longitude), address: m.location.address, name: m.location.name };
  }
  return null;
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (env.metaAppSecret) {
    const sig = (req.headers.get('x-hub-signature-256') || '').replace(/^sha256=/, '');
    const want = createHmac('sha256', env.metaAppSecret).update(raw).digest('hex');
    const a = Buffer.from(want); const b = Buffer.from(sig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response('Bad signature', { status: 401 });
  }
  let body: { entry?: { changes?: { value?: { messages?: MetaMsg[]; metadata?: { phone_number_id?: string } } }[] }[] };
  try { body = JSON.parse(raw); } catch { return new Response('Bad JSON', { status: 400 }); }

  const msgs = (body.entry || []).flatMap((e) => (e.changes || []).flatMap((c) => (c.value?.messages || []).map((m) => ({ m, pid: c.value?.metadata?.phone_number_id }))));
  if (msgs.length) {
    after(async () => {
      for (const { m, pid } of msgs) {
        const em = toEngine(m);
        if (!em) continue;
        try { await handleInbound('meta', pid, m.from, em, `m:${m.id}`, { adRef: m.referral ? (m.referral.source_id || m.referral.source_url || m.referral.headline || 'ad') : undefined }); } catch (e) { console.error('PicAssist meta webhook', e); }
      }
    });
  }
  return NextResponse.json({ ok: true });
}
