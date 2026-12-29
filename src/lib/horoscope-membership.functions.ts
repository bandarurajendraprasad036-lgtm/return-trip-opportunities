import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { HOROSCOPE_OFFER_KEY, indianMobile, parseOffer } from '@/lib/horoscope-offer';

const adminDb = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;
const payments = () => import('@/lib/horoscope-payments.server');

const proof = { phone: z.string().max(20), key: z.string().regex(/^[0-9a-f]{32}$/) };
const birth = z.object({
  name: z.string().trim().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(day => day >= '1900-01-01' && Date.parse(`${day}T00:00:00+05:30`) <= Date.now(), 'సరైన పుట్టిన తేదీ ఇవ్వండి'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  place: z.string().trim().min(1).max(120),
  latitude: z.number().min(6).max(38),
  longitude: z.number().min(68).max(98),
});

export type Membership = { phone: string; key: string; until: string };

const NOT_MEMBER = 'సభ్యత్వం కనిపించలేదు లేదా గడువు ముగిసింది · Membership not found or expired';

async function requireMember(db: SupabaseClient, data: { phone: string; key: string }) {
  const phone = indianMobile(data.phone);
  if (!phone) throw new Error(NOT_MEMBER);
  const until = await (await payments()).verifiedMemberUntil(db, phone, data.key);
  if (!until) throw new Error(NOT_MEMBER);
  return { phone, until };
}

/**
 * ₹ yearly membership (admin-set, ₹30 default): a payment screenshot unlocks it at once for 365 days. Paying again
 * while it runs adds 365 days to the current end. The key is shown to this browser only; its hash is stored.
 */
export const buyHoroscopeMembership = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ phone: z.string().max(20), screenshot: z.string().min(20).max(6_000_000).optional() }).parse(input))
  .handler(async ({ data }): Promise<Membership> => {
    const phone = indianMobile(data.phone);
    if (!phone) throw new Error('సరైన WhatsApp నంబర్ ఇవ్వండి · Enter a valid WhatsApp number');
    const db = await adminDb();
    const setting = await db.from('app_settings').select('value').eq('key', HOROSCOPE_OFFER_KEY).maybeSingle();
    const price = parseOffer(setting.data?.value).yearly;
    if (price > 0 && !data.screenshot) throw new Error(`₹${price} చెల్లించి స్క్రీన్‌షాట్ జత చేయండి · Attach the ₹${price} payment screenshot`);
    const { MEMBERSHIP_DAYS, membershipUntil, sha256, storeScreenshot } = await payments();
    const screenshotPath = price > 0 && data.screenshot ? await storeScreenshot(db, phone, data.screenshot, 'yearly') : null;
    const current = await membershipUntil(db, phone);
    const startsAt = current ? new Date(current) : new Date();
    const expiresAt = new Date(startsAt.getTime() + MEMBERSHIP_DAYS * 86_400_000);
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    const saved = await db.from('horoscope_memberships').insert({
      phone, key_hash: sha256(key), price: screenshotPath ? price : 0, screenshot_path: screenshotPath,
      starts_at: startsAt.toISOString(), expires_at: expiresAt.toISOString(),
    });
    if (saved.error) throw new Error('సభ్యత్వం నమోదు కాలేదు, మళ్ళీ ప్రయత్నించండి · Please try again');
    return { phone, key, until: expiresAt.toISOString() };
  });

/** Whether this browser's saved membership (or a report key on that number) is still running. */
export const getHoroscopeMembership = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object(proof).parse(input))
  .handler(async ({ data }) => {
    const db = await adminDb();
    const phone = indianMobile(data.phone);
    if (!phone) return { until: null };
    return { until: await (await payments()).verifiedMemberUntil(db, phone, data.key) };
  });

const istTime = (date: Date | null) => date
  ? date.toLocaleTimeString('te-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true, weekday: 'short' })
  : '';

/** Members: tithi, vara and nakshatra at sunrise for the next 7 days, with the time each tithi and nakshatra ends. */
export const getMemberPanchang = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object(proof).parse(input))
  .handler(async ({ data }) => {
    await requireMember(await adminDb(), data);
    const { panchangFor } = await import('../../api/_panchang');
    const { VARA_NAMES } = await import('../../api/_matching');
    const today = new Date(Date.now() + 5.5 * 3_600_000);
    return Array.from({ length: 7 }, (_, offset) => {
      const day = new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
      const p = panchangFor(day);
      return {
        day, vara: VARA_NAMES[new Date(`${day}T12:00:00Z`).getUTCDay()]!,
        tithi: `${p.tithi.paksha} ${p.tithi.name}`, tithiEnds: istTime(p.tithi.ends),
        nakshatra: p.nakshatra.name, nakshatraEnds: istTime(p.nakshatra.ends), rashi: p.rashi.name,
      };
    });
  });

async function requireAdmin(context: { supabase: SupabaseClient; userId: string }) {
  const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
  if (role.error || role.data !== true) throw new Error('Admin only');
}

/** Admin: the latest yearly memberships (newest first). */
export const listHoroscopeMemberships = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context as never);
    const rows = await (await adminDb()).from('horoscope_memberships').select('id,phone,price,screenshot_path,starts_at,expires_at,created_at')
      .order('created_at', { ascending: false }).limit(100);
    if (rows.error) throw new Error('సభ్యుల జాబితా రాలేదు · Could not load members');
    return rows.data.map(row => ({ id: row.id as string, phone: row.phone as string, price: row.price as number, hasScreenshot: !!row.screenshot_path,
      startsAt: row.starts_at as string, expiresAt: row.expires_at as string, createdAt: row.created_at as string }));
  });

/** Admin: a short-lived link to one yearly membership payment screenshot. */
export const openMembershipScreenshot = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context as never);
    const db = await adminDb();
    const row = await db.from('horoscope_memberships').select('screenshot_path').eq('id', data.id).maybeSingle();
    const path = row.data?.screenshot_path as string | undefined;
    if (row.error || !path) throw new Error('స్క్రీన్‌షాట్ లేదు · No screenshot');
    const signed = await db.storage.from('horoscope-payments').createSignedUrl(path, 300);
    if (signed.error) throw new Error('తెరవలేకపోయాం · Could not open');
    return { url: signed.data.signedUrl };
  });

/** Members: boy & girl lagna, rashi, nakshatra-pada and the Ashtakoota 36-guna match. */
export const getMemberMarriageMatch = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ ...proof, boy: birth, girl: birth }).parse(input))
  .handler(async ({ data }) => {
    await requireMember(await adminDb(), data);
    const { ashtakoota, chartOf } = await import('../../api/_matching');
    const chart = (person: z.infer<typeof birth>) => ({
      name: person.name, place: person.place,
      ...chartOf({ date: person.date, time: person.time, place: { latitude: person.latitude, longitude: person.longitude } }),
    });
    const boy = chart(data.boy), girl = chart(data.girl);
    return { boy, girl, match: ashtakoota(boy, girl) };
  });
