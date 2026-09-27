export const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
] as const;

const STATE_SET = new Set<string>(INDIAN_STATES);

/** Optional field: absent/blank -> null; non-blank must match the list. */
export function normalizeState(value: unknown): { ok: true; state: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, state: null };
  const s = String(value).trim();
  if (!s) return { ok: true, state: null };
  if (!STATE_SET.has(s)) return { ok: false, error: 'Invalid state.' };
  return { ok: true, state: s };
}
