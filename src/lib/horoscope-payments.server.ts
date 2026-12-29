import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { validChatImage } from '@/lib/chat-rules';

const MAX_SCREENSHOT_BYTES = 4 * 1024 * 1024;
export const MEMBERSHIP_DAYS = 365;

function decodeScreenshot(dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const bytes = Uint8Array.from(atob(match[2]!), c => c.charCodeAt(0));
  if (bytes.length > MAX_SCREENSHOT_BYTES || !validChatImage(bytes, match[1]!)) return null;
  return { bytes, type: match[1]!, ext: match[1] === 'image/png' ? 'png' : match[1] === 'image/webp' ? 'webp' : 'jpg' };
}

/** Payment screenshots are kept privately for the admin to look at later; they are accepted at once, as the owner asked. */
export async function storeScreenshot(db: SupabaseClient, phone: string, dataUrl: string, kind: string) {
  const image = decodeScreenshot(dataUrl);
  if (!image) throw new Error('స్క్రీన్‌షాట్ ఫోటో (JPG/PNG, 4MB లోపు) జత చేయండి · Attach a JPG/PNG screenshot under 4MB');
  const path = `${phone}/${kind}-${crypto.randomUUID()}.${image.ext}`;
  const uploaded = await db.storage.from('horoscope-payments').upload(path, image.bytes, { contentType: image.type });
  if (uploaded.error) throw new Error('స్క్రీన్‌షాట్ అప్‌లోడ్ కాలేదు · Screenshot upload failed');
  return path;
}

export const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

/** When this number's yearly membership ends (ISO), or null when it has none running. */
export async function membershipUntil(db: SupabaseClient, phone: string): Promise<string | null> {
  const row = await db.from('horoscope_memberships').select('expires_at').eq('phone', phone)
    .gt('expires_at', new Date().toISOString()).order('expires_at', { ascending: false }).limit(1).maybeSingle();
  if (row.error) throw new Error('ఇప్పుడు తెరవలేకపోయాం · Please try again');
  return (row.data?.expires_at as string | undefined) ?? null;
}

/**
 * The member proves the number with the key this browser got at payment, or with the private key of any of their own
 * jathakam reports on that number, so the membership opens on a new phone from a saved report link too.
 */
export async function verifiedMemberUntil(db: SupabaseClient, phone: string, key: string) {
  const until = await membershipUntil(db, phone);
  if (!until) return null;
  const own = await db.from('horoscope_memberships').select('id').eq('phone', phone).eq('key_hash', sha256(key)).limit(1).maybeSingle();
  if (own.data) return until;
  const report = await db.from('horoscope_requests').select('id').eq('phone', phone).eq('access_key', key).limit(1).maybeSingle();
  return report.data ? until : null;
}
