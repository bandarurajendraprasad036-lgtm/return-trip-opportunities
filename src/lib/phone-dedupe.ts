import { supabase } from '@/integrations/supabase/client';

/** Standard 10-digit Indian mobile (strips +91, 91, a leading 0, spaces and dashes), or null when not valid. */
export function normalizeMobile(value: string | null | undefined): string | null {
  const digits = String(value ?? '').replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}

/** Keeps the first row of each normalised number (number stored in 10-digit form); later repeats are dropped. */
export function dedupeByMobile<T>(rows: T[], mobileOf: (row: T) => string, withMobile: (row: T, mobile: string) => T) {
  const seen = new Set<string>();
  const unique: T[] = [];
  let duplicates = 0;
  for (const row of rows) {
    const mobile = normalizeMobile(mobileOf(row));
    if (!mobile) { unique.push(row); continue; }
    if (seen.has(mobile)) { duplicates++; continue; }
    seen.add(mobile);
    unique.push(withMobile(row, mobile));
  }
  return { unique, duplicates };
}

/** "X కొత్త నంబర్లు సేవ్ అయ్యాయి, Y డబుల్ నంబర్లు తొలగించబడ్డాయి" */
export function duplicateSummary(saved: number, duplicates: number) {
  return duplicates > 0
    ? `${saved} కొత్త నంబర్లు సేవ్ అయ్యాయి, ${duplicates} డబుల్ నంబర్లు తొలగించబడ్డాయి`
    : `${saved} కొత్త నంబర్లు సేవ్ అయ్యాయి`;
}

/** How many numbers of a just-submitted contacts batch were really saved (numbers saved before are skipped). */
export async function savedInBatch(batchId: string) {
  const { count, error } = await supabase.from('provider_contacts').select('id', { count: 'exact', head: true }).eq('batch_id', batchId);
  return error ? null : count ?? 0;
}

/** After any contact-picker or .vcf import, the admin's switch goes back OFF on every phone. */
export async function lockBulkContacts() {
  await supabase.rpc('lock_bulk_contacts').then(() => undefined, () => undefined);
}
