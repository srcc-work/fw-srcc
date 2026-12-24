import cron from 'node-cron';
import { emptyOldBins, remindExpiring } from '../almiraControllers';

/** Every morning: reminders for documents that run out, and bins older than 30 days are emptied. */
export function startAlmiraJob() {
  cron.schedule('30 8 * * *', async () => {
    try { await remindExpiring(); await emptyOldBins(); } catch (err: any) { console.error('[Almira job]', err.message); }
  }, { timezone: 'Asia/Kolkata' });
}
