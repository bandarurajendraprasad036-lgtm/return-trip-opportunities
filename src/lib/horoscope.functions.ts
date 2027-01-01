import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { HOROSCOPE_OFFER_KEY, indianMobile, parseOffer, reportPrice } from '@/lib/horoscope-offer';

const freeCode = async (code: string) => (await import('@/lib/horoscope-code.server')).isFreeCode(code);
const engine = () => import('../../api/_horoscope');
const adminDb = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;

const DAILY_LIMIT_PER_PHONE = 3;
const HOURLY_LIMIT_SITE = 200;
const VIEW_FIELDS = 'id,access_key,phone,full_name,birth_date,birth_time,birth_place,rashi,language,question,report,influence,remedies,remedies_status,remedies_price,question_credits,question_packs,qa,followups,sent_at,status,life_report,life_report_status';

const requestInput = z.object({
  name: z.string().trim().min(1).max(80),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  birthTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().or(z.literal('')),
  birthPlace: z.string().trim().max(80).optional(),
  rashi: z.string().trim().max(40).optional(),
  phone: z.string().max(20),
  question: z.string().trim().max(500).optional(),
  language: z.string().regex(/^[a-z]{2}$/).default('te'),
  code: z.string().max(30).optional(),
  screenshot: z.string().max(6_000_000).optional(),
});
const keyInput = { id: z.string().uuid(), key: z.string().regex(/^[0-9a-f]{32}$/) };

export type HoroscopeQA = { q: string; a: string; at: string };
export type HoroscopeView = {
  id: string; key: string; name: string; birthDate: string; report: string | null; remedies: string | null; remediesStatus: string;
  question: string | null; questionCredits: number; qa: HoroscopeQA[]; prices: { remedies: number; questions: number; yearly: number; lifeReport: number }; status: string;
  /** The ₹ detailed life report, only once paid and written. */
  lifeReport: string | null; lifeReportStatus: string;
  /** This report's number has a yearly membership running until then (ISO): remedies and questions need no payment. */
  memberUntil: string | null; phone: string;
};

const payments = () => import('@/lib/horoscope-payments.server');
const storeScreenshot = async (db: SupabaseClient, phone: string, dataUrl: string, kind: string) => (await payments()).storeScreenshot(db, phone, dataUrl, kind);
const memberUntil = async (db: SupabaseClient, phone: string) => (await payments()).membershipUntil(db, phone);
const NOT_PAID = 'స్క్రీన్‌షాట్ జత చేయండి లేదా వార్షిక సభ్యత్వం తీసుకోండి · Attach the screenshot or take the yearly membership';

type Row = Record<string, any>;

async function prices(db: SupabaseClient) {
  const setting = await db.from('app_settings').select('value').eq('key', HOROSCOPE_OFFER_KEY).maybeSingle();
  return parseOffer(setting.data?.value);
}

function toView(row: Row, offer: { remedies: number; questions: number; yearly: number; lifeReport: number }, memberUntilAt: string | null = null): HoroscopeView {
  const paid = row['remedies_status'] === 'sent';
  const lifeReportStatus = row['life_report_status'] ?? 'none';
  return {
    lifeReport: lifeReportStatus === 'sent' ? row['life_report'] ?? null : null, lifeReportStatus,
    id: row['id'], key: row['access_key'], name: row['full_name'], birthDate: row['birth_date'], report: row['report'] ?? null,
    // Remedies are only ever returned once they were paid for.
    remedies: paid ? row['remedies'] ?? null : null,
    remediesStatus: row['remedies_status'], question: row['question'] ?? null, questionCredits: row['question_credits'] ?? 0,
    qa: Array.isArray(row['qa']) ? row['qa'] : [], prices: { remedies: row['remedies_price'] ?? offer.remedies, questions: offer.questions, yearly: offer.yearly, lifeReport: offer.lifeReport }, status: row['status'],
    memberUntil: memberUntilAt, phone: row['phone'],
  };
}

/** The report's private link key is the only access check, so it is compared on the server in the query itself. */
async function loadOwned(db: SupabaseClient, id: string, key: string) {
  const row = await db.from('horoscope_requests').select(VIEW_FIELDS).eq('id', id).eq('access_key', key).maybeSingle();
  if (row.error) throw new Error('ఇప్పుడు తెరవలేకపోయాం · Please try again');
  if (!row.data) throw new Error('ఈ జాతకం దొరకలేదు · Report not found');
  return row.data as Row;
}

/**
 * The horoscope prices for everyone. Visitors cannot read this app_settings key directly (only admins can), so
 * without this the dialog showed default prices and missed Payment Mode ON. The QR image is not sent.
 */
export const getHoroscopeOffer = createServerFn({ method: 'GET' }).handler(async () => {
  const offer = await prices(await adminDb());
  return { ...offer, qr: '' };
});

/** Whether a typed secret password makes the report free; checked on the server so the bundle has no list. */
export const checkHoroscopeCode = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ code: z.string().max(30) }).parse(input))
  .handler(async ({ data }) => ({ free: await freeCode(data.code) }));

/**
 * Writes the general 2027 report right away and returns it to show on the site; the member also gets a WhatsApp
 * notice with the report link, and the full text in the chat as soon as they message 7995799088.
 * Free while Payment Mode is OFF; when ON, the jaivaasavi password or a payment screenshot is needed.
 * Graha doshas & remedies and questions are never included here: they are paid separately.
 */
export const submitHoroscope = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => requestInput.parse(input))
  .handler(async ({ data }) => {
    const phone = indianMobile(data.phone);
    if (!phone) throw new Error('సరైన 10 అంకెల వాట్సాప్ నంబర్ ఇవ్వండి · Enter a valid 10-digit WhatsApp number');
    const birth = Date.parse(`${data.birthDate}T00:00:00+05:30`);
    if (!Number.isFinite(birth) || birth > Date.now() || data.birthDate < '1900-01-01') throw new Error('సరైన పుట్టిన తేదీ ఇవ్వండి · Enter a valid birth date');

    const db = await adminDb();
    const offer = await prices(db);
    const price = reportPrice(offer);
    const free = !!data.code && await freeCode(data.code);
    if (data.code && !free && !data.screenshot) throw new Error('పాస్‌వర్డ్ సరిగా లేదు · Wrong password');
    if (price > 0 && !free && !data.screenshot) throw new Error(`₹${price} చెల్లించి స్క్రీన్‌షాట్ జత చేయండి · Attach the ₹${price} payment screenshot`);

    const since = new Date(Date.now() - 86_400_000).toISOString();
    const recent = await db.from('horoscope_requests').select('id', { count: 'exact', head: true }).eq('phone', phone).gt('created_at', since);
    if (recent.error) throw new Error('ఇప్పుడు నమోదు కాలేదు · Please try again');
    if ((recent.count ?? 0) >= DAILY_LIMIT_PER_PHONE) throw new Error('ఈ నంబర్‌కు ఈరోజు జాతకాలు పూర్తయ్యాయి. రేపు మళ్ళీ ప్రయత్నించండి · Daily limit reached');
    // The form is open to guests, so a site-wide ceiling stops a flood of random numbers and AI reports.
    const lastHour = await db.from('horoscope_requests').select('id', { count: 'exact', head: true }).gt('created_at', new Date(Date.now() - 3_600_000).toISOString());
    if (lastHour.error || (lastHour.count ?? 0) >= HOURLY_LIMIT_SITE) throw new Error('ఇప్పుడు చాలా మంది అడుగుతున్నారు. కొద్దిసేపటి తర్వాత ప్రయత్నించండి · Busy, try again soon');

    const paidWithScreenshot = price > 0 && !free;
    const screenshotPath = paidWithScreenshot && data.screenshot ? await storeScreenshot(db, phone, data.screenshot, 'report') : null;
    const saved = await db.from('horoscope_requests').insert({
      phone, full_name: data.name, birth_date: data.birthDate, birth_time: data.birthTime || null, birth_place: data.birthPlace || null,
      rashi: data.rashi || null, question: data.question || null, language: data.language,
      access: free ? 'free_code' : paidWithScreenshot ? 'screenshot' : 'free', price: paidWithScreenshot ? price : 0,
      screenshot_path: screenshotPath, status: 'sending', attempts: 1,
    }).select(VIEW_FIELDS).single();
    if (saved.error) throw new Error('వివరాలు నమోదు కాలేదు · Details not saved');
    const row = saved.data as Row;

    const { writeHoroscope, istDay } = await engine();
    let report: { body: string; influence: string | null };
    try {
      report = await writeHoroscope(row as any, istDay(new Date()));
    } catch (error) {
      console.error('[horoscope] site report failed', error instanceof Error ? error.message : error);
      // Left waiting: the member's next WhatsApp message writes and sends it instead.
      await db.from('horoscope_requests').update({ status: 'waiting_hi' }).eq('id', row['id']);
      throw new Error('జాతకం తయారు కావడంలో ఆలస్యం. కొద్దిసేపు ఆగి మళ్ళీ "జాతకం చూడండి" నొక్కండి · Report delayed, please try again shortly');
    }
    const done = await db.from('horoscope_requests').update({
      status: 'sent', report: report.body, influence: report.influence, sent_at: new Date().toISOString(), remedies_status: 'offered', remedies_price: offer.remedies,
    }).eq('id', row['id']).select(VIEW_FIELDS).single();
    if (done.error) throw new Error('జాతకం సేవ్ కాలేదు · Report not saved');
    // The report is shown on screen (and its page / PDF); no WhatsApp notice is sent, so it costs no Authkey balance.
    return toView(done.data as Row, offer);
  });

/** The report page and the dialog's saved report. */
export const getHoroscopeReport = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object(keyInput).parse(input))
  .handler(async ({ data }) => {
    const db = await adminDb();
    const row = await loadOwned(db, data.id, data.key);
    // The report's private key proves the number, so its running membership is shown (and can be saved on this phone).
    return toView(row, await prices(db), await memberUntil(db, row['phone']));
  });

/** ₹ graha doshas & remedies: a payment screenshot or a running yearly membership on this number, never the password. */
export const unlockHoroscopeRemedies = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ ...keyInput, screenshot: z.string().min(20).max(6_000_000).optional() }).parse(input))
  .handler(async ({ data }) => {
    const db = await adminDb();
    const row = await loadOwned(db, data.id, data.key);
    const offer = await prices(db);
    const until = await memberUntil(db, row['phone']);
    if (row['remedies_status'] === 'sent') return toView(row, offer, until);
    if (!row['report']) throw new Error('ముందు జాతకం రిపోర్ట్ రావాలి · Get the report first');
    if (!data.screenshot && !until) throw new Error(NOT_PAID);
    const path = data.screenshot ? await storeScreenshot(db, row['phone'], data.screenshot, 'remedies') : null;
    const claimed = await db.from('horoscope_requests').update({ remedies_status: 'sending', remedies_paid_at: new Date().toISOString(), remedies_screenshot_path: path })
      .eq('id', row['id']).in('remedies_status', ['offered', 'failed', 'none']).select('id');
    if (claimed.error) throw new Error('ఇప్పుడు కాలేదు · Please try again');
    if (!claimed.data?.length) throw new Error('పరిహారాలు తయారవుతున్నాయి, కొద్దిసేపట్లో మళ్ళీ తెరవండి · Already being prepared');
    const { writeRemedies, istDay } = await engine();
    try {
      const remedies = await writeRemedies(row as any, row['influence'] ?? null, istDay(new Date()));
      const done = await db.from('horoscope_requests').update({ remedies_status: 'sent', remedies }).eq('id', row['id']).select(VIEW_FIELDS).single();
      if (done.error) throw done.error;
      return toView(done.data as Row, offer, until);
    } catch (error) {
      console.error('[horoscope] site remedies failed', error instanceof Error ? error.message : error);
      await db.from('horoscope_requests').update({ remedies_status: 'failed' }).eq('id', row['id']);
      throw new Error('పరిహారాలు తయారు కావడంలో ఆలస్యం. మళ్ళీ ప్రయత్నించండి (మళ్ళీ చెల్లించవద్దు) · Delayed, try again without paying again');
    }
  });

/**
 * ₹ detailed life report: always needs its own payment screenshot (not included in the yearly membership, never the
 * password). The status claim in the update stops a double tap from writing it twice.
 */
export const unlockHoroscopeLifeReport = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ ...keyInput, screenshot: z.string().min(20).max(6_000_000).optional() }).parse(input))
  .handler(async ({ data }) => {
    const db = await adminDb();
    const row = await loadOwned(db, data.id, data.key);
    const offer = await prices(db);
    const until = await memberUntil(db, row['phone']);
    if (row['life_report_status'] === 'sent') return toView(row, offer, until);
    if (!row['report']) throw new Error('ముందు జాతకం రిపోర్ట్ రావాలి · Get the report first');
    // A report that failed while being written was already paid for, so retrying needs no new screenshot.
    const retry = row['life_report_status'] === 'failed';
    if (!retry && !data.screenshot) throw new Error(`₹${offer.lifeReport} చెల్లించి స్క్రీన్‌షాట్ జత చేయండి · Attach the ₹${offer.lifeReport} payment screenshot`);
    const path = !retry && data.screenshot ? await storeScreenshot(db, row['phone'], data.screenshot, 'life-report') : null;
    const claimed = await db.from('horoscope_requests')
      .update({ life_report_status: 'sending', ...(retry ? {} : { life_report_paid_at: new Date().toISOString(), life_report_screenshot_path: path }) })
      .eq('id', row['id']).in('life_report_status', retry ? ['failed'] : ['none']).select('id');
    if (claimed.error) throw new Error('ఇప్పుడు కాలేదు · Please try again');
    if (!claimed.data?.length) throw new Error('నివేదిక తయారవుతోంది, కొద్దిసేపట్లో మళ్ళీ తెరవండి · Already being prepared');
    const { writeLifeReport, istDay } = await engine();
    try {
      const lifeReport = await writeLifeReport(row as any, istDay(new Date()));
      const done = await db.from('horoscope_requests').update({ life_report_status: 'sent', life_report: lifeReport }).eq('id', row['id']).select(VIEW_FIELDS).single();
      if (done.error) throw done.error;
      return toView(done.data as Row, offer, until);
    } catch (error) {
      console.error('[horoscope] life report failed', error instanceof Error ? error.message : error);
      await db.from('horoscope_requests').update({ life_report_status: 'failed' }).eq('id', row['id']);
      throw new Error('నివేదిక తయారు కావడంలో ఆలస్యం. మళ్ళీ నొక్కండి (మళ్ళీ చెల్లించవద్దు) · Delayed, try again without paying again');
    }
  });

/**
 * ₹ for 5 more questions about this one chart (another person's details are a new report and a new payment).
 * A running yearly membership on this number gives the next 5 without a screenshot, whenever they run out.
 */
export const buyHoroscopeQuestions = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ ...keyInput, screenshot: z.string().min(20).max(6_000_000).optional() }).parse(input))
  .handler(async ({ data }) => {
    const db = await adminDb();
    const row = await loadOwned(db, data.id, data.key);
    const until = await memberUntil(db, row['phone']);
    if (!data.screenshot && !until) throw new Error(NOT_PAID);
    if (!data.screenshot && (row['question_credits'] ?? 0) > 0) return toView(row, await prices(db), until);
    const path = data.screenshot ? await storeScreenshot(db, row['phone'], data.screenshot, 'questions') : null;
    const { QUESTIONS_PER_PACK } = await engine();
    const updated = await db.from('horoscope_requests').update({
      question_credits: (row['question_credits'] ?? 0) + QUESTIONS_PER_PACK, question_packs: (row['question_packs'] ?? 0) + 1,
      ...(path ? { question_screenshot_path: path } : {}),
    }).eq('id', row['id']).eq('question_packs', row['question_packs'] ?? 0).select(VIEW_FIELDS).single();
    if (updated.error) throw new Error('ఇప్పుడు కాలేదు, మళ్ళీ ప్రయత్నించండి · Please try again');
    return toView(updated.data as Row, await prices(db), until);
  });

export const askHoroscopeQuestion = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ ...keyInput, question: z.string().trim().min(4).max(600) }).parse(input))
  .handler(async ({ data }) => {
    const db = await adminDb();
    let row = await loadOwned(db, data.id, data.key);
    const until = await memberUntil(db, row['phone']);
    const { spendQuestionCredit, istDay, QUESTIONS_PER_PACK } = await engine();
    if ((row['question_credits'] ?? 0) <= 0 && until) {
      // Members never see "buy a pack": the next 5 are added for them, and the counts stay right for the admin.
      const topped = await db.from('horoscope_requests').update({ question_credits: QUESTIONS_PER_PACK, question_packs: (row['question_packs'] ?? 0) + 1 })
        .eq('id', row['id']).eq('question_packs', row['question_packs'] ?? 0).select(VIEW_FIELDS).maybeSingle();
      row = topped.data ? topped.data as Row : await loadOwned(db, data.id, data.key);
    }
    if ((row['question_credits'] ?? 0) <= 0) throw new Error('ప్రశ్నలు అయిపోయాయి. ముందు ప్రశ్నల ప్యాక్ తీసుకోండి · No questions left');
    try {
      const result = await spendQuestionCredit(db, row as any, data.question, istDay(new Date()));
      if (!result?.answer) throw new Error('BUSY');
    } catch (error) {
      console.error('[horoscope] site question failed', error instanceof Error ? error.message : error);
      throw new Error('ఇప్పుడు సమాధానం రాలేదు. మళ్ళీ అడగండి (ప్రశ్న లెక్కలోకి రాలేదు) · Try again, the question was not counted');
    }
    return toView(await loadOwned(db, data.id, data.key), await prices(db), until);
  });

/** Admin: a short-lived link to one payment screenshot. */
export const openHoroscopeScreenshot = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), kind: z.enum(['report', 'remedies', 'questions']).default('report') }).parse(input))
  .handler(async ({ data, context }) => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (role.error || role.data !== true) throw new Error('Admin only');
    const db = await adminDb();
    const column = data.kind === 'remedies' ? 'remedies_screenshot_path' : data.kind === 'questions' ? 'question_screenshot_path' : 'screenshot_path';
    const row = await db.from('horoscope_requests').select(column).eq('id', data.id).maybeSingle();
    const path = (row.data as Row | null)?.[column] as string | undefined;
    if (row.error || !path) throw new Error('స్క్రీన్‌షాట్ లేదు · No screenshot');
    const signed = await db.storage.from('horoscope-payments').createSignedUrl(path, 300);
    if (signed.error) throw new Error('తెరవలేకపోయాం · Could not open');
    return { url: signed.data.signedUrl };
  });
