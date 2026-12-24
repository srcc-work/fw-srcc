const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function formatPeriodLabel(period: string): string {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** "December 2026" for a month run, "Session 2026-27" for a session run. */
export const runLabel = (run: { period: string; label?: string | null }) => run.label ? `Session ${run.label}` : formatPeriodLabel(run.period);

export function currentPeriod(now = new Date()): string {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** IST-aligned month bounds for a "YYYY-MM" period, or null if malformed. */
export function periodBoundsFromString(period: string): { periodStart: Date; periodEnd: Date } | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  return {
    periodStart: new Date(Date.UTC(year, month, 1, 0, 0, 0, 0) - IST_OFFSET_MS),
    periodEnd: new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999) - IST_OFFSET_MS),
  };
}
