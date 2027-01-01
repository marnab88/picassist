/** Sends one message to a customer from the business app (booking confirmations, changes) and records it in the inbox. */
import { addMessage, type Contact } from './crm';
import { effectiveChannel, getPlatform, getTenantData, type Tenant } from './tenants';
import { automationOf, sendFollowUp } from './followups';
import { bump } from './stats';

export async function notifyCustomer(t: Tenant, contact: Contact | undefined, phone: string, text: string, by: string) {
  if (contact && !contact.consent.optIn) return { sent: false, reason: 'no WhatsApp consent' };
  const p = await getPlatform();
  const data = await getTenantData(t);
  try {
    await sendFollowUp(t, effectiveChannel(t, p), automationOf(t), contact, phone, text, data.settings.name || t.businessName);
    await addMessage(t.id, phone, { at: new Date().toISOString(), dir: 'out', by, text, status: 'sent' });
    await bump('out', t.id);
    return { sent: true };
  } catch (e) {
    await addMessage(t.id, phone, { at: new Date().toISOString(), dir: 'out', by, text, status: 'failed', error: (e as Error).message });
    return { sent: false, reason: (e as Error).message };
  }
}
