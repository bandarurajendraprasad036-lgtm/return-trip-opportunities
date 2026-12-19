import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { APP_GUIDE_STEPS, bulkKeys, sendAllRotating } from './_whatsapp-config.js';

const SITE = 'https://www.gayatrione.com';
const PER_RUN = 10;
const NO_REPLY = '\n\n(ఇవి వద్దంటే NO అని రిప్లై ఇవ్వండి.)';

export const setupLink = (phone: string) => `${SITE}/?setup=${phone}`;
export const subscribeLink = (phone: string) => `${SITE}/subscribe?phone=${phone}`;

export const registeredMessage = (phone: string) =>
  `అన్నయ్యా, మీ రిజిస్ట్రేషన్ పూర్తయింది! 🎉 కింది లింక్ నొక్కి 'Install App' (డౌన్‌లోడ్) నొక్కి, ఆ తర్వాత గంట (Bell) నొక్కి 'Allow' పై టచ్ చేయండి: ${setupLink(phone)}`;

/** Reply to "రిజిస్ట్రేషన్ / ఎలా / జాయిన్ / లింక్ / డౌన్లోడ్ / Register": setup link with this number + bell steps. */
export const registerHelpText = (phone: string) =>
  `నమస్కారం అన్నయ్యా 🙏 గాయత్రి వన్ లో రిజిస్ట్రేషన్ చాలా సులభం:\n\n` +
  `1️⃣ ఈ లింక్ నొక్కండి 👉 ${setupLink(phone)}\n` +
  `2️⃣ 'Install App' (డౌన్‌లోడ్) నొక్కండి\n` +
  `3️⃣ పైన కనిపించే పసుపు (Yellow) గంట 🔔 నోటిఫికేషన్ బటన్ నొక్కి 'Allow' చేయండి — మీ ఊరి పనులు నేరుగా మీ ఫోన్‌కే వస్తాయి.\n\n` +
  `గైడ్ వీడియో కింద పంపుతున్నాం 👇`;

export type OnboardingKind = 'day1' | 'day2' | 'day3' | 'day4' | 'day5' | 'sunday_setup' | 'sunday_subscribe' | 'daily_setup' | 'daily_post';

/**
 * The morning message for each step. App pushes get the same words without the WhatsApp "reply NO" line.
 * daily_setup goes every day until the app is installed with the bell allowed; daily_post every day after that.
 */
export function onboardingMessage(kind: OnboardingKind, phone: string, business: boolean, viaWhatsApp: boolean) {
  const text = {
    daily_setup: `నమస్కారం అన్నయ్యా 🙏 ఈరోజే గాయత్రి వన్ యాప్ డౌన్‌లోడ్ చేసి, గంట కొట్టండి (Allow) & మీ మొబైల్ నంబర్ ఇవ్వండి — మీ ఊరి పనులు, వెహికల్ లోడ్లు, కస్టమర్లు నేరుగా మీ ఫోన్‌కే వస్తారు: ${setupLink(phone)}`
      + (viaWhatsApp ? `\n\n${APP_GUIDE_STEPS}` : ''),
    daily_post: `నమస్కారం అన్నయ్యా 🙏 ఈరోజు మీకు ఏం కావాలి? పని, వెహికల్, సర్వీస్ — ఈరోజే పోస్ట్ చేయండి / గంట కొట్టండి. మీ ఊరి వాళ్ళకి వెంటనే తెలుస్తుంది: ${SITE}`,
    day1: `నమస్కారం అన్నయ్యా 🙏 గాయత్రి వన్ కి స్వాగతం! మీ ఊరి పనులు, కస్టమర్ల కాల్స్ నేరుగా మీ ఫోన్‌కే రావాలంటే, ఒక్కసారి ఈ లింక్ నొక్కి యాప్ డౌన్‌లోడ్ చేసి, గంట నొక్కి 'Allow' చేయండి. రెండు నిమిషాల పని మాత్రమే: ${setupLink(phone)}`,
    day2: `అన్నయ్యా, చిన్న గుర్తు 🙏 మీ ఫోన్‌లో ఇంకా గంట 'Allow' కాలేదు. ఇది ఆన్ చేస్తే మీ ఊరి కొత్త పనులు వెంటనే మీకు తెలుస్తాయి: ${setupLink(phone)}`,
    day3: `అన్నయ్యా, ఈరోజు మీ ఊరిలో మీ పనికి సంబంధించిన కొత్త పనుల కోసం కస్టమర్లు వెతుకుతున్నారు. గాయత్రి వన్ లో మీ పేరు ఉంటే వాళ్ళు నేరుగా మిమ్మల్నే పిలుస్తారు 🙏\n${SITE}`,
    day4: `అన్నయ్యా, మీ ఊరి పనులు నేరుగా మీ ఫోన్‌కే వస్తే మీకు ఎంతో సమయం, కమీషన్ ఆదా అవుతాయి. మధ్యవర్తి అవసరం లేదు — కస్టమర్ నేరుగా మీకే ఫోన్ చేస్తారు 🙏\n${SITE}`,
    day5: `నమస్కారం అన్నయ్యా, మీ ఊరిలో వచ్చే పనుల నంబర్లు నేరుగా మీ ఫోన్‌కే రావాలంటే, మీకు వీలైనప్పుడు 3 నెలల చందా (కేవలం 749/- రూపాయలు మాత్రమే) తీసుకోగలరని మా చిన్న విన్నపం: ${subscribeLink(phone)}`
      + (business ? '\n\n🚚 మీరు వ్యాపారం / వాహనాలు నడుపుతుంటే, ఇదే 749/- చందాతో రిటర్న్ ట్రిప్స్ (తిరుగు ప్రయాణం లోడ్లు) కూడా మీకే ముందుగా వస్తాయి.' : ''),
    sunday_setup: `నమస్కారం అన్నయ్యా 🙏 ఆదివారం చిన్న గుర్తు: గంట 'Allow' చేస్తే మీ ఊరి కొత్త పనులు వెంటనే మీ ఫోన్‌కే వస్తాయి: ${setupLink(phone)}`,
    sunday_subscribe: `నమస్కారం అన్నయ్యా 🙏 ఆదివారం చిన్న గుర్తు: మీ ఊరి పనుల నంబర్లు నేరుగా మీ ఫోన్‌కే రావాలంటే, వీలైనప్పుడు 3 నెలల చందా (749/-) తీసుకోగలరు: ${subscribeLink(phone)}`,
  }[kind];
  return viaWhatsApp ? text + NO_REPLY : text;
}

/** App notification (bell is allowed on the phone): the push dispatcher delivers it within a minute. */
export async function notifyInApp(db: SupabaseClient, userId: string, message: string): Promise<string | null> {
  const { data, error } = await db.from('notifications').insert({ user_id: userId, message }).select('id').single();
  if (error) { console.error('[onboarding] app notification failed', error.message); return null; }
  return data.id as string;
}

/** Daily morning updates (5-day steps, Sunday reminders, then daily setup / post nudges), 08:10-09:00 IST, one per person per morning. */
export async function runOnboarding(db: SupabaseClient) {
  const { data, error } = await db.rpc('claim_onboarding_messages', { _size: PER_RUN });
  if (error) throw error;
  const due = (data ?? []) as { phone: string; user_id: string | null; kind: OnboardingKind; business: boolean; push: boolean }[];
  let app = 0, whatsapp = 0;
  const keys = due.some(row => !row.push) ? await bulkKeys(db) : [];
  for (const row of due) {
    if (row.push && row.user_id) {
      const message = onboardingMessage(row.kind, row.phone, row.business, false);
      const notificationId = await notifyInApp(db, row.user_id, message);
      if (notificationId) {
        app++;
        // Same message by WhatsApp later this morning if Firebase does not accept the push (see runPushFallbacks).
        await db.from('whatsapp_onboarding').update({ last_notification_id: notificationId, last_message: onboardingMessage(row.kind, row.phone, row.business, true), fallback_checked: false, updated_at: new Date().toISOString() }).eq('phone', row.phone);
        continue;
      }
    }
    const [result] = await sendAllRotating(keys.length ? keys : await bulkKeys(db), [row.phone], onboardingMessage(row.kind, row.phone, row.business, true));
    if (result?.ok) whatsapp++;
    await db.from('whatsapp_onboarding').update({ last_channel: result?.ok ? 'whatsapp' : 'failed' }).eq('phone', row.phone);
  }
  return { due: due.length, app, whatsapp };
}

/** App pushes from this morning that Firebase did not accept within 15 minutes: send the same text by WhatsApp. */
export async function runPushFallbacks(db: SupabaseClient) {
  const { data, error } = await db.rpc('claim_push_fallbacks', { _size: 20 });
  if (error) throw error;
  const due = (data ?? []) as { phone: string; message: string }[];
  if (!due.length) return { fallbacks: 0 };
  const keys = await bulkKeys(db);
  let sent = 0;
  for (const row of due) {
    const [result] = await sendAllRotating(keys, [row.phone], row.message);
    if (result?.ok) sent++;
  }
  return { fallbacks: due.length, sent };
}
