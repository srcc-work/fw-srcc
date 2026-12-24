import cron from 'node-cron';
import { deliverQueued, failStuckMessages, isWhatsAppConfigured } from '../../../shared/whatsapp';

/** Retries messages that failed for a temporary reason, once a minute. */
export function startWhatsAppJob() {
  if (!isWhatsAppConfigured()) return;
  cron.schedule('* * * * *', async () => {
    try { await failStuckMessages(); await deliverQueued(); } catch (err: any) { console.error('[WhatsApp job]', err.message); }
  });
}
