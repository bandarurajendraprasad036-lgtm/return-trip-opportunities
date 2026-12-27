import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { validChatImage } from '@/lib/chat-rules';
import { HOROSCOPE_OFFER_KEY, indianMobile, parseOffer } from '@/lib/horoscope-offer';

const freeCode = async (code: string) => (await import('@/lib/horoscope-code.server')).isFreeCode(code);

const MAX_SCREENSHOT_BYTES = 4 * 1024 * 1024;
const DAILY_LIMIT_PER_PHONE = 3;
const HOURLY_LIMIT_SITE = 200;

const requestInput = z.object({
  name: z.string().trim().min(1).max(80),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  birthTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().or(z.literal('')),
  birthPlace: z.string().trim().max(80).optional(),
  rashi: z.string().trim().max(40).optional(),
  phone: z.string().max(20),
  question: z.string().trim().max(500).optional(),
  language: z.string().regex(/^[a-z]{2}$/).default('te'),
  offer: z.enum(['local', 'outside']),
  code: z.string().max(30).optional(),
  screenshot: z.string().max(6_000_000).optional(),
});

function decodeScreenshot(dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const bytes = Uint8Array.from(atob(match[2]!), c => c.charCodeAt(0));
  if (bytes.length > MAX_SCREENSHOT_BYTES || !validChatImage(bytes, match[1]!)) return null;
  return { bytes, type: match[1]!, ext: match[1] === 'image/png' ? 'png' : match[1] === 'image/webp' ? 'webp' : 'jpg' };
}

/** Whether a typed secret password makes the horoscope free; checked on the server so the bundle has no list. */
export const checkHoroscopeCode = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ code: z.string().max(30) }).parse(input))
  .handler(async ({ data }) => ({ free: await freeCode(data.code) }));

/**
 * Saves a horoscope request. Access is either a valid secret password (₹0) or a payment screenshot, which is
 * accepted at once as the owner asked; the screenshot is kept for the admin to look at later. The report itself is
 * written and sent when the member's "Hi" reaches WhatsApp.
 */
export const submitHoroscope = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => requestInput.parse(input))
  .handler(async ({ data }) => {
    const phone = indianMobile(data.phone);
    if (!phone) throw new Error('సరైన 10 అంకెల వాట్సాప్ నంబర్ ఇవ్వండి · Enter a valid 10-digit WhatsApp number');
    const birth = Date.parse(`${data.birthDate}T00:00:00+05:30`);
    if (!Number.isFinite(birth) || birth > Date.now() || data.birthDate < '1900-01-01') throw new Error('సరైన పుట్టిన తేదీ ఇవ్వండి · Enter a valid birth date');
    const free = !!data.code && await freeCode(data.code);
    if (!free && data.code && !data.screenshot) throw new Error('పాస్‌వర్డ్ సరిగా లేదు · Wrong password');

    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const recent = await db.from('horoscope_requests').select('id', { count: 'exact', head: true }).eq('phone', phone).gt('created_at', since);
    if (recent.error) throw new Error('ఇప్పుడు నమోదు కాలేదు · Please try again');
    if ((recent.count ?? 0) >= DAILY_LIMIT_PER_PHONE) throw new Error('ఈ నంబర్‌కు ఈరోజు జాతకాలు పూర్తయ్యాయి. రేపు మళ్ళీ ప్రయత్నించండి · Daily limit reached');
    // The form is open to guests, so a site-wide ceiling stops a flood of random numbers and uploads.
    const lastHour = await db.from('horoscope_requests').select('id', { count: 'exact', head: true }).gt('created_at', new Date(Date.now() - 3_600_000).toISOString());
    if (lastHour.error || (lastHour.count ?? 0) >= HOURLY_LIMIT_SITE) throw new Error('ఇప్పుడు చాలా మంది అడుగుతున్నారు. కొద్దిసేపటి తర్వాత ప్రయత్నించండి · Busy, try again soon');

    const setting = await db.from('app_settings').select('value').eq('key', HOROSCOPE_OFFER_KEY).maybeSingle();
    const offer = parseOffer(setting.data?.value);
    let screenshotPath: string | null = null;
    if (!free && data.screenshot) {
      const image = decodeScreenshot(data.screenshot);
      if (!image) throw new Error('స్క్రీన్‌షాట్ ఫోటో (JPG/PNG, 4MB లోపు) జత చేయండి · Attach a JPG/PNG screenshot under 4MB');
      screenshotPath = `${phone}/${crypto.randomUUID()}.${image.ext}`;
      const uploaded = await db.storage.from('horoscope-payments').upload(screenshotPath, image.bytes, { contentType: image.type });
      if (uploaded.error) throw new Error('స్క్రీన్‌షాట్ అప్‌లోడ్ కాలేదు · Screenshot upload failed');
    }

    const saved = await db.from('horoscope_requests').insert({
      phone,
      full_name: data.name,
      birth_date: data.birthDate,
      birth_time: data.birthTime || null,
      birth_place: data.birthPlace || null,
      rashi: data.rashi || null,
      question: data.question || null,
      language: data.language,
      access: free ? 'free_code' : 'screenshot',
      price: free ? 0 : data.offer === 'outside' ? offer.outside : offer.local,
      screenshot_path: screenshotPath,
    }).select('id').single();
    if (saved.error) throw new Error('వివరాలు నమోదు కాలేదు · Details not saved');
    return { id: saved.data.id };
  });

/** Admin: a short-lived link to one payment screenshot. */
export const openHoroscopeScreenshot = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (role.error || role.data !== true) throw new Error('Admin only');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const row = await db.from('horoscope_requests').select('screenshot_path').eq('id', data.id).maybeSingle();
    if (row.error || !row.data?.screenshot_path) throw new Error('స్క్రీన్‌షాట్ లేదు · No screenshot');
    const signed = await db.storage.from('horoscope-payments').createSignedUrl(row.data.screenshot_path, 300);
    if (signed.error) throw new Error('తెరవలేకపోయాం · Could not open');
    return { url: signed.data.signedUrl };
  });
