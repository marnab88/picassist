/**
 * Plain-text mode for channels without WhatsApp buttons or lists (Wishper).
 * Buttons and list rows become numbered lines; a reply of "2" (or the option's words) is turned back into
 * the tap the engine expects. Quantity lists stay as typed numbers, because "6" there means six, not row 6.
 */
import type { Button, InMessage, OutMessage, Template } from '../bot/types';

export type Menu = Button[];

const NUM = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

function adjustText(text: string, tpl?: Template) {
  text = text.replace(/\b([Tt])ap (?=\*|the |a |one )/g, (_m, t: string) => (t === 'T' ? 'Choose ' : 'choose '));
  if (tpl && text === tpl.addressPrompt) {
    return text.replace(/\s*Or share your location 📍/, '') + '\n\n📍 Please *type* the address. A location pin cannot reach us yet.';
  }
  return text;
}

export function renderText(m: OutMessage, tpl?: Template): { text: string; menu: Menu | null } {
  if (m.type === 'text') return { text: adjustText(m.text, tpl), menu: null };
  const opts: Menu = m.type === 'buttons'
    ? m.buttons.map((b) => ({ id: b.id, title: b.title }))
    : m.rows.map((r) => ({ id: r.id, title: r.title + (r.description ? ` · ${r.description}` : '') }));
  const isQty = opts.length > 0 && opts.every((o) => o.id.startsWith('qty:'));
  const lines = opts.map((o, i) => (isQty ? `• ${o.title}` : `${NUM[i] || `${i + 1}.`} ${o.title}`));
  const hint = isQty ? '_Type a number, for example *2*._' : '_Reply with the number of your choice._';
  const footer = m.footer ? `\n_${m.footer}_` : '';
  return { text: `${adjustText(m.text, tpl)}\n\n${lines.join('\n')}\n\n${hint}${footer}`, menu: isQty ? null : opts };
}

const clean = (s: string) => s.toLowerCase().replace(/\s*·.*$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Maps a typed reply onto the last menu shown to this person, or leaves it as text. */
export function parseReply(text: string, menu: Menu | null): InMessage {
  const t = text.trim();
  if (menu && menu.length) {
    const digits = t.replace(/[^\d]/g, '');
    if (/^\s*\d{1,2}\s*[.)]?\s*$/.test(t)) {
      const n = Number(digits);
      if (n >= 1 && n <= menu.length) return { type: 'button', id: menu[n - 1].id, title: menu[n - 1].title };
    }
    const c = clean(t);
    const hit = c && menu.find((o) => clean(o.title) === c);
    if (hit) return { type: 'button', id: hit.id, title: hit.title };
  }
  return { type: 'text', text: t };
}
