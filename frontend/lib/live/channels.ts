/** The two ways PicAssist can send a WhatsApp message. Secrets come only from environment variables. */
import type { OutMessage } from '../bot/types';

export type ChannelName = 'wishper' | 'meta';

export const env = {
  wishperBase: (process.env.WISHPER_BASE_URL || 'https://wapi.wishper.in').replace(/\/$/, ''),
  wishperKey: process.env.WISHPER_API_KEY || '',
  wishperSession: process.env.WISHPER_SESSION || '',
  wishperSecret: process.env.WISHPER_WEBHOOK_SECRET || '',
  metaToken: process.env.META_ACCESS_TOKEN || '',
  metaPhoneId: process.env.META_PHONE_NUMBER_ID || '',
  metaAppSecret: process.env.META_APP_SECRET || '',
  metaVerify: process.env.META_VERIFY_TOKEN || '',
  metaVersion: process.env.META_GRAPH_VERSION || 'v21.0',
};

export function channelReady(c: ChannelName) {
  return c === 'wishper' ? Boolean(env.wishperKey) : Boolean(env.metaToken);
}

/** Wishper: plain text only. */
export async function sendWishper(to: string, text: string, session?: string): Promise<string> {
  if (!env.wishperKey) throw new Error('WISHPER_API_KEY is not set');
  const res = await fetch(`${env.wishperBase}/v2/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': env.wishperKey },
    body: JSON.stringify({ recipient: to, text, ...((session || env.wishperSession) ? { session: session || env.wishperSession } : {}) }),
    cache: 'no-store',
  });
  const j = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string; data?: { message_id?: string } };
  if (!res.ok || !j.success) throw new Error(`Wishper send failed (${res.status}): ${j.message || 'no reason given'}`);
  return j.data?.message_id || '';
}

const cut = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s);

/** Same shape as backend/app/Services/WhatsApp/CloudApi.php::payload(). */
export function metaPayload(to: string, m: OutMessage) {
  const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to };
  if (m.type === 'buttons') {
    return { ...base, type: 'interactive', interactive: {
      type: 'button', body: { text: cut(m.text, 1024) }, ...(m.footer ? { footer: { text: cut(m.footer, 60) } } : {}),
      action: { buttons: m.buttons.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id, title: cut(b.title, 20) } })) },
    } };
  }
  if (m.type === 'list') {
    return { ...base, type: 'interactive', interactive: {
      type: 'list', body: { text: cut(m.text, 1024) }, ...(m.footer ? { footer: { text: cut(m.footer, 60) } } : {}),
      action: { button: cut(m.button, 20), sections: [{ title: 'Choose one', rows: m.rows.slice(0, 10).map((r) => ({
        id: r.id, title: cut(r.title, 24), ...(r.description ? { description: cut(r.description, 72) } : {}),
      })) }] },
    } };
  }
  return { ...base, type: 'text', text: { body: cut(m.text, 4096), preview_url: true } };
}

export async function sendMeta(to: string, m: OutMessage, phoneNumberId?: string): Promise<string> {
  if (!env.metaToken || !(phoneNumberId || env.metaPhoneId)) throw new Error('META_ACCESS_TOKEN / META_PHONE_NUMBER_ID are not set');
  const res = await fetch(`https://graph.facebook.com/${env.metaVersion}/${phoneNumberId || env.metaPhoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.metaToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(metaPayload(to, m)),
    cache: 'no-store',
  });
  const j = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`Meta send failed (${res.status}): ${j.error?.message || ''}`);
  return j.messages?.[0]?.id || '';
}

/** Meta: an approved template, for messages outside the 24-hour customer-service window. Params fill {{1}}, {{2}}… */
export async function sendMetaTemplate(to: string, name: string, lang: string, params: string[], phoneNumberId?: string): Promise<string> {
  if (!env.metaToken || !(phoneNumberId || env.metaPhoneId)) throw new Error('META_ACCESS_TOKEN / META_PHONE_NUMBER_ID are not set');
  const body = {
    messaging_product: 'whatsapp', to, type: 'template',
    template: { name, language: { code: lang }, components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: p.replace(/\s*\n+\s*/g, ' · ').slice(0, 1000) })) }] },
  };
  const res = await fetch(`https://graph.facebook.com/${env.metaVersion}/${phoneNumberId || env.metaPhoneId}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${env.metaToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
  });
  const j = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`Meta template failed (${res.status}): ${j.error?.message || ''}`);
  return j.messages?.[0]?.id || '';
}
