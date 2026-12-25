/** All-India original-number search: tier 2 (Google Business Profile through Serper) rules, shared with tests. */

/** Serper's free plan: 2,500 searches. After that the town's 100-member alert takes over silently. */
export const SERPER_FREE_SEARCHES = 2500;
/** A town + service that found nothing is not searched again for 30 days. */
export const MISS_RETRY_DAYS = 30;

const AGGREGATORS = /justdial|indiamart|sulekha|tradeindia|jdmagicbox/i;
/** Virtual / IVR forwarding numbers used by listing sites (e.g. 07947…, 08045…, 04046…). */
const VIRTUAL_PREFIXES = ['0794', '0804', '0404'];

export type SerperPlace = { title?: string; address?: string; phoneNumber?: string; website?: string; cid?: string; category?: string };
export type OriginalNumber = { name: string; phone: string; address: string | null; placeCid: string | null };

/** 10-digit mobile ("9876543210") or 0 + STD landline ("08702234567"); null when it is not a usable Indian number. */
export function indianPhone(raw: string | undefined | null) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 13 && digits.startsWith('091')) digits = digits.slice(3);
  // No STD code starts with 9, so "09…" is a mobile written with a 0; "07…" / "08…" stay landlines.
  if (digits.length === 11 && digits.startsWith('09')) digits = digits.slice(1);
  if (/^[6-9]\d{9}$/.test(digits)) return digits;
  if (/^[2-5]\d{9}$/.test(digits)) return `0${digits}`;
  if (/^0[1-9]\d{9}$/.test(digits)) return digits;
  return null;
}

/** Written with the 0 (07947…) or after +91 without it (7947…, 8045…, 4046…). */
export const isVirtualNumber = (phone: string) => VIRTUAL_PREFIXES.some(prefix => phone.startsWith(prefix) || phone.startsWith(prefix.slice(1)));
export const isAggregator = (...texts: (string | undefined | null)[]) => texts.some(text => AGGREGATORS.test(text ?? ''));

/** Only the owner's own Google Business number: aggregator listings and virtual / IVR numbers are dropped. */
export function originalNumbers(places: SerperPlace[]): OriginalNumber[] {
  const seen = new Set<string>();
  const kept: OriginalNumber[] = [];
  for (const place of places) {
    if (isAggregator(place.website, place.title)) continue;
    const phone = indianPhone(place.phoneNumber);
    if (!phone || isVirtualNumber(phone) || seen.has(phone)) continue;
    const name = (place.title ?? '').trim().slice(0, 120);
    if (!name) continue;
    seen.add(phone);
    kept.push({ name, phone, address: place.address?.trim().slice(0, 240) || null, placeCid: place.cid?.slice(0, 40) || null });
  }
  return kept.slice(0, 5);
}

/** The Serper key (40 hex characters), also when a whole link like "https://…?apiKey=<key>" was pasted. */
export function serperKey(raw: string | undefined) {
  const value = (raw ?? '').trim();
  if (/^[0-9a-f]{40}$/i.test(value)) return value;
  return value.match(/(?<![0-9a-f])[0-9a-f]{40}(?![0-9a-f])/i)?.[0] ?? (value || null);
}

export const lookupKey = (category: string, town: string) => `${category.trim().toLowerCase()}|${town.trim().toLowerCase()}`.slice(0, 200);

/** Calling link that works for mobiles (+91) and STD landlines (0…). */
export const telHref = (phone: string) => (phone.startsWith('0') ? `tel:${phone}` : `tel:+91${phone}`);
